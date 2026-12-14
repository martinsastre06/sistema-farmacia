import { Request, Response } from 'express';
import { pool, query } from '../db/connection';

export const listarVencimientos = async (req: Request, res: Response) => {
  try {
    const diasRaw = Number(req.query.dias ?? 90);
    const dias = Number.isFinite(diasRaw) && diasRaw > 0 ? Math.min(Math.floor(diasRaw), 3650) : 90;

    const result = await query(
      `SELECT
          l.id,
          l.producto_id,
          p.codigo_barras,
          p.troquel,
          p.descripcion,
          p.tipo_producto,
          l.numero_lote,
          l.fecha_vencimiento,
          l.cantidad,
          (l.fecha_vencimiento - ((NOW() AT TIME ZONE 'America/Argentina/Cordoba')::date))::int AS dias_restantes,
          CASE
            WHEN l.fecha_vencimiento < ((NOW() AT TIME ZONE 'America/Argentina/Cordoba')::date) THEN 'VENCIDO'
            WHEN l.fecha_vencimiento <= (((NOW() AT TIME ZONE 'America/Argentina/Cordoba')::date) + ($1::int * INTERVAL '1 day'))::date THEN 'PROXIMO'
            ELSE 'VIGENTE'
          END AS estado_vencimiento
       FROM lotes_productos l
       INNER JOIN productos p ON p.id = l.producto_id
       WHERE l.cantidad > 0
         AND l.fecha_vencimiento <= (((NOW() AT TIME ZONE 'America/Argentina/Cordoba')::date) + ($1::int * INTERVAL '1 day'))::date
       ORDER BY l.fecha_vencimiento ASC, l.id ASC`,
      [dias]
    );

    return res.json({
      dias,
      lotes: result.rows
    });
  } catch (error) {
    console.error('Error al listar vencimientos:', error);
    return res.status(500).json({ mensaje: 'Error al obtener los vencimientos' });
  }
};

export const listarLotesPorProducto = async (req: Request, res: Response) => {
  try {
    const productoId = Number(req.params.productoId);
    if (!Number.isInteger(productoId) || productoId <= 0) {
      return res.status(400).json({ mensaje: 'productoId inválido' });
    }

    const result = await query(
      `SELECT
          id,
          producto_id,
          numero_lote,
          fecha_vencimiento,
          cantidad,
          (fecha_vencimiento - ((NOW() AT TIME ZONE 'America/Argentina/Cordoba')::date))::int AS dias_restantes,
          created_at
       FROM lotes_productos
       WHERE producto_id = $1 AND cantidad > 0
       ORDER BY fecha_vencimiento ASC, id ASC`,
      [productoId]
    );

    return res.json(result.rows);
  } catch (error) {
    console.error('Error al listar lotes del producto:', error);
    return res.status(500).json({ mensaje: 'Error al consultar lotes del producto' });
  }
};

export const crearLote = async (req: Request, res: Response) => {
  const { producto_id, numero_lote, fecha_vencimiento, cantidad } = req.body;

  const prodId = Number(producto_id);
  const cant = Number(cantidad);
  const fechaStr = typeof fecha_vencimiento === 'string' ? fecha_vencimiento.trim() : '';

  if (!Number.isInteger(prodId) || prodId <= 0) {
    return res.status(400).json({ mensaje: 'producto_id inválido' });
  }
  if (!Number.isInteger(cant) || cant <= 0) {
    return res.status(400).json({ mensaje: 'La cantidad debe ser un entero mayor a 0' });
  }
  if (!/^\d{4}-\d{2}-\d{2}$/.test(fechaStr)) {
    return res.status(400).json({ mensaje: 'La fecha de vencimiento debe tener formato YYYY-MM-DD' });
  }

  const client = await pool.connect();

  try {
    await client.query('BEGIN');

    const prodRes = await client.query(
      'SELECT id FROM productos WHERE id = $1 FOR UPDATE',
      [prodId]
    );
    if (prodRes.rows.length === 0) {
      await client.query('ROLLBACK');
      return res.status(404).json({ mensaje: 'Producto no encontrado' });
    }

    const loteLimpio = numero_lote ? String(numero_lote).trim() : null;

    const existenteRes = await client.query(
      `SELECT id, cantidad
       FROM lotes_productos
       WHERE producto_id = $1
         AND fecha_vencimiento = $2::date
         AND COALESCE(numero_lote, '') = COALESCE($3, '')
       ORDER BY id ASC
       LIMIT 1
       FOR UPDATE`,
      [prodId, fechaStr, loteLimpio]
    );

    let loteGuardado;
    if (existenteRes.rows.length > 0) {
      const updLote = await client.query(
        `UPDATE lotes_productos
         SET cantidad = cantidad + $1
         WHERE id = $2
         RETURNING *`,
        [cant, existenteRes.rows[0].id]
      );
      loteGuardado = updLote.rows[0];
    } else {
      const insLote = await client.query(
        `INSERT INTO lotes_productos (producto_id, numero_lote, fecha_vencimiento, cantidad)
         VALUES ($1, $2, $3::date, $4)
         RETURNING *`,
        [prodId, loteLimpio, fechaStr, cant]
      );
      loteGuardado = insLote.rows[0];
    }

    const prodActualizadoRes = await client.query(
      `UPDATE productos
       SET stock_actual = COALESCE(stock_actual, 0) + $1
       WHERE id = $2
       RETURNING *`,
      [cant, prodId]
    );

    await client.query('COMMIT');

    return res.status(201).json({
      lote: loteGuardado,
      producto: prodActualizadoRes.rows[0]
    });
  } catch (error: any) {
    try {
      await client.query('ROLLBACK');
    } catch {
      // Ignorar error secundario
    }
    console.error('Error al registrar lote:', error);
    return res.status(500).json({
      mensaje: 'Error al registrar el lote',
      detalle: error?.message || String(error)
    });
  } finally {
    client.release();
  }
};