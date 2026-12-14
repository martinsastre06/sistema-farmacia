import { Request, Response } from 'express';
import { pool, query } from '../db/connection';

interface ItemCompraInput {
  producto_id: number;
  cantidad: number;
  precio_costo_unitario?: number;
  numero_lote?: string | null;
  fecha_vencimiento?: string | null;
}

export const listarCompras = async (_req: Request, res: Response) => {
  try {
    const result = await query(
      `SELECT
          c.id,
          c.proveedor,
          c.numero_comprobante,
          c.fecha_comprobante,
          c.total_compra,
          c.observaciones,
          c.created_at,
          COUNT(dc.id)::int AS cantidad_renglones
       FROM compras c
       LEFT JOIN detalle_compras dc ON dc.compra_id = c.id
       GROUP BY c.id
       ORDER BY c.id DESC
       LIMIT 30`
    );

    return res.json(result.rows);
  } catch (error) {
    console.error('Error al listar compras:', error);
    return res.status(500).json({ mensaje: 'Error al obtener compras/remitos' });
  }
};

export const crearCompra = async (req: Request, res: Response) => {
  const {
    proveedor,
    numero_comprobante,
    fecha_comprobante,
    observaciones,
    items
  } = req.body;

  const proveedorLimpio = typeof proveedor === 'string' ? proveedor.trim() : '';
  if (!proveedorLimpio) {
    return res.status(400).json({ mensaje: 'El proveedor es obligatorio' });
  }
  if (!Array.isArray(items) || items.length === 0) {
    return res.status(400).json({ mensaje: 'El remito debe tener al menos un ítem' });
  }

  for (const item of items as ItemCompraInput[]) {
    const prodId = Number(item.producto_id);
    const cant = Number(item.cantidad);
    if (!Number.isInteger(prodId) || prodId <= 0 || !Number.isInteger(cant) || cant <= 0) {
      return res.status(400).json({
        mensaje: 'Cada ítem debe tener producto_id y cantidad entera mayor a 0'
      });
    }
    if (item.fecha_vencimiento && !/^\d{4}-\d{2}-\d{2}$/.test(String(item.fecha_vencimiento).trim())) {
      return res.status(400).json({
        mensaje: 'La fecha de vencimiento debe tener formato YYYY-MM-DD'
      });
    }
  }

  const client = await pool.connect();

  try {
    await client.query('BEGIN');

    let totalCompra = 0;
    const itemsPreparados = [];

    for (const item of items as ItemCompraInput[]) {
      const prodId = Number(item.producto_id);
      const cant = Number(item.cantidad);

      const prodRes = await client.query(
        'SELECT id, precio_costo, stock_actual, stock_minimo FROM productos WHERE id = $1 FOR UPDATE',
        [prodId]
      );
      if (prodRes.rows.length === 0) {
        await client.query('ROLLBACK');
        return res.status(404).json({ mensaje: `Producto con id ${prodId} no encontrado` });
      }

      const prod = prodRes.rows[0];
      const costoUnitario =
        item.precio_costo_unitario !== undefined &&
        item.precio_costo_unitario !== null &&
        String(item.precio_costo_unitario).trim() !== ''
          ? Number(item.precio_costo_unitario)
          : Number(prod.precio_costo ?? 0);

      if (!Number.isFinite(costoUnitario) || costoUnitario < 0) {
        await client.query('ROLLBACK');
        return res.status(400).json({ mensaje: 'El precio de costo unitario debe ser >= 0' });
      }

      const subtotal = Number((cant * costoUnitario).toFixed(2));
      totalCompra = Number((totalCompra + subtotal).toFixed(2));

      itemsPreparados.push({
        producto_id: prodId,
        cantidad: cant,
        precio_costo_unitario: costoUnitario,
        subtotal,
        numero_lote: item.numero_lote ? String(item.numero_lote).trim() : null,
        fecha_vencimiento: item.fecha_vencimiento ? String(item.fecha_vencimiento).trim() : null,
        stock_minimo: Number(prod.stock_minimo ?? 5)
      });
    }

    const fechaComp =
      typeof fecha_comprobante === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(fecha_comprobante.trim())
        ? fecha_comprobante.trim()
        : null;

    const compraRes = await client.query(
      `INSERT INTO compras (proveedor, numero_comprobante, fecha_comprobante, total_compra, observaciones)
       VALUES ($1, $2, COALESCE($3::date, ((NOW() AT TIME ZONE 'America/Argentina/Cordoba')::date)), $4, $5)
       RETURNING *`,
      [
        proveedorLimpio,
        numero_comprobante ? String(numero_comprobante).trim() : null,
        fechaComp,
        totalCompra,
        observaciones ? String(observaciones).trim() : null
      ]
    );

    const compra = compraRes.rows[0];

    for (const det of itemsPreparados) {
      await client.query(
        `INSERT INTO detalle_compras (
           compra_id, producto_id, cantidad, precio_costo_unitario, subtotal, numero_lote, fecha_vencimiento
         )
         VALUES ($1, $2, $3, $4, $5, $6, $7::date)`,
        [
          compra.id,
          det.producto_id,
          det.cantidad,
          det.precio_costo_unitario,
          det.subtotal,
          det.numero_lote,
          det.fecha_vencimiento
        ]
      );

      const updProd = await client.query(
        `UPDATE productos
         SET stock_actual = COALESCE(stock_actual, 0) + $1,
             precio_costo = $2
         WHERE id = $3
         RETURNING stock_actual, stock_minimo`,
        [det.cantidad, det.precio_costo_unitario, det.producto_id]
      );

      if (det.fecha_vencimiento) {
        const loteExistente = await client.query(
          `SELECT id
           FROM lotes_productos
           WHERE producto_id = $1
             AND fecha_vencimiento = $2::date
             AND COALESCE(numero_lote, '') = COALESCE($3, '')
           ORDER BY id ASC
           LIMIT 1
           FOR UPDATE`,
          [det.producto_id, det.fecha_vencimiento, det.numero_lote]
        );

        if (loteExistente.rows.length > 0) {
          await client.query(
            `UPDATE lotes_productos
             SET cantidad = cantidad + $1
             WHERE id = $2`,
            [det.cantidad, loteExistente.rows[0].id]
          );
        } else {
          await client.query(
            `INSERT INTO lotes_productos (producto_id, numero_lote, fecha_vencimiento, cantidad)
             VALUES ($1, $2, $3::date, $4)`,
            [det.producto_id, det.numero_lote, det.fecha_vencimiento, det.cantidad]
          );
        }
      }

      const nuevoStock = Number(updProd.rows[0]?.stock_actual ?? 0);
      const stockMin = Number(updProd.rows[0]?.stock_minimo ?? 5);
      if (nuevoStock > stockMin) {
        await client.query(
          `UPDATE faltantes_drogueria
           SET estado = 'RESUELTO', updated_at = NOW()
           WHERE producto_id = $1 AND estado IN ('PENDIENTE', 'PEDIDO')`,
          [det.producto_id]
        );
      }
    }

    await client.query('COMMIT');

    return res.status(201).json({
      compra,
      items: itemsPreparados
    });
  } catch (error: any) {
    try {
      await client.query('ROLLBACK');
    } catch {
      // Ignorar error secundario
    }
    console.error('Error al registrar compra/remito:', error);
    return res.status(500).json({
      mensaje: 'Error al registrar el remito/compra',
      detalle: error?.message || String(error)
    });
  } finally {
    client.release();
  }
};