import { Request, Response } from 'express';
import { pool, query } from '../db/connection';

interface ItemVentaInput {
  producto_id: number;
  cantidad: number;
  porcentaje_cobertura?: number;
}

interface CrearVentaBody {
  metodo_pago?: string;
  medio_pago?: string;
  cliente_id?: number | null;
  obra_social_id?: number | null;
  numero_afiliado?: string | null;
  numero_receta?: string | null;
  items: ItemVentaInput[];
}

export const crearVenta = async (req: Request, res: Response) => {
  const {
    metodo_pago,
    medio_pago,
    cliente_id,
    obra_social_id,
    numero_afiliado,
    numero_receta,
    items
  }: CrearVentaBody = req.body;
  const metodoPagoFinal = metodo_pago || medio_pago || 'EFECTIVO';

  if (!Array.isArray(items) || items.length === 0) {
    return res.status(400).json({ mensaje: 'El carrito debe tener al menos un producto' });
  }

  for (const item of items) {
    if (!item.producto_id || !Number.isInteger(item.cantidad) || item.cantidad <= 0) {
      return res.status(400).json({ mensaje: 'Cada ítem debe tener producto_id y cantidad entera mayor a 0' });
    }
  }

  const client = await pool.connect();

  try {
    await client.query('BEGIN');

    let clienteIdFinal: number | null = null;
    if (cliente_id !== undefined && cliente_id !== null && String(cliente_id).trim() !== '') {
      const cliIdNum = Number(cliente_id);
      if (!Number.isInteger(cliIdNum) || cliIdNum <= 0) {
        await client.query('ROLLBACK');
        return res.status(400).json({ mensaje: 'cliente_id inválido' });
      }

      const cliRes = await client.query(
        'SELECT id, activo FROM clientes WHERE id = $1',
        [cliIdNum]
      );
      if (cliRes.rows.length === 0 || cliRes.rows[0].activo === false) {
        await client.query('ROLLBACK');
        return res.status(404).json({ mensaje: 'Cliente no encontrado o inactivo' });
      }

      clienteIdFinal = cliIdNum;
    }

    let porcentajeDefaultOs = 0;
    let obraSocialIdFinal: number | null = null;

    if (obra_social_id !== undefined && obra_social_id !== null && String(obra_social_id).trim() !== '') {
      const osIdNum = Number(obra_social_id);
      if (!Number.isInteger(osIdNum) || osIdNum <= 0) {
        await client.query('ROLLBACK');
        return res.status(400).json({ mensaje: 'obra_social_id inválido' });
      }

      const osRes = await client.query(
        'SELECT id, porcentaje_cobertura_default, activa FROM obras_sociales WHERE id = $1',
        [osIdNum]
      );

      if (osRes.rows.length === 0 || osRes.rows[0].activa === false) {
        await client.query('ROLLBACK');
        return res.status(404).json({ mensaje: 'Obra social no encontrada o inactiva' });
      }

      obraSocialIdFinal = osIdNum;
      porcentajeDefaultOs = Number(osRes.rows[0].porcentaje_cobertura_default ?? 0);
    }

    let totalVenta = 0;
    let montoObraSocialTotal = 0;
    let montoPacienteTotal = 0;

    const detallesPreparados: {
      producto_id: number;
      cantidad: number;
      precio_unitario: number;
      subtotal: number;
      porcentaje_cobertura: number;
      monto_cubierto: number;
      monto_paciente: number;
    }[] = [];

    for (const item of items) {
      const prodRes = await client.query(
        'SELECT id, descripcion, tipo_producto, precio_venta, stock_actual FROM productos WHERE id = $1 FOR UPDATE',
        [item.producto_id]
      );

      if (prodRes.rows.length === 0) {
        await client.query('ROLLBACK');
        return res.status(404).json({ mensaje: `Producto con id ${item.producto_id} no encontrado` });
      }

      const prod = prodRes.rows[0];
      const stockDisponible = Number(prod.stock_actual ?? 0);

      if (stockDisponible < item.cantidad) {
        await client.query('ROLLBACK');
        return res.status(400).json({
          mensaje: `Stock insuficiente para "${prod.descripcion}". Disponible: ${stockDisponible}, solicitado: ${item.cantidad}`,
        });
      }

      const precioUnitario = Number(prod.precio_venta);
      const subtotal = Number((precioUnitario * item.cantidad).toFixed(2));

      let pctCobertura = 0;
      if (obraSocialIdFinal !== null) {
        if (item.porcentaje_cobertura !== undefined && item.porcentaje_cobertura !== null) {
          const pctItem = Number(item.porcentaje_cobertura);
          if (!Number.isFinite(pctItem) || pctItem < 0 || pctItem > 100) {
            await client.query('ROLLBACK');
            return res.status(400).json({ mensaje: 'El porcentaje de cobertura debe estar entre 0 y 100' });
          }
          pctCobertura = pctItem;
        } else if (String(prod.tipo_producto || '').toUpperCase() === 'MEDICAMENTO') {
          pctCobertura = porcentajeDefaultOs;
        }
      }

      const montoCubierto = Number(((subtotal * pctCobertura) / 100).toFixed(2));
      const montoPacienteItem = Number((subtotal - montoCubierto).toFixed(2));

      totalVenta = Number((totalVenta + subtotal).toFixed(2));
      montoObraSocialTotal = Number((montoObraSocialTotal + montoCubierto).toFixed(2));
      montoPacienteTotal = Number((montoPacienteTotal + montoPacienteItem).toFixed(2));

      detallesPreparados.push({
        producto_id: item.producto_id,
        cantidad: item.cantidad,
        precio_unitario: precioUnitario,
        subtotal,
        porcentaje_cobertura: Number(pctCobertura.toFixed(2)),
        monto_cubierto: montoCubierto,
        monto_paciente: montoPacienteItem,
      });
    }

    const ventaRes = await client.query(
      `INSERT INTO ventas (
         metodo_pago, total, cliente_id, obra_social_id, numero_afiliado, numero_receta,
         monto_obra_social, monto_paciente, estado
       )
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, 'COMPLETADA')
       RETURNING *`,
      [
        metodoPagoFinal,
        totalVenta,
        clienteIdFinal,
        obraSocialIdFinal,
        obraSocialIdFinal && numero_afiliado ? String(numero_afiliado).trim() : null,
        obraSocialIdFinal && numero_receta ? String(numero_receta).trim() : null,
        montoObraSocialTotal,
        montoPacienteTotal,
      ]
    );

    const venta = ventaRes.rows[0];

    for (const det of detallesPreparados) {
      await client.query(
        `INSERT INTO detalle_ventas (
           venta_id, producto_id, cantidad, precio_unitario, subtotal,
           porcentaje_cobertura, monto_cubierto, monto_paciente
         )
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8)`,
        [
          venta.id,
          det.producto_id,
          det.cantidad,
          det.precio_unitario,
          det.subtotal,
          det.porcentaje_cobertura,
          det.monto_cubierto,
          det.monto_paciente,
        ]
      );

      await client.query(
        `UPDATE productos
         SET stock_actual = stock_actual - $1
         WHERE id = $2`,
        [det.cantidad, det.producto_id]
      );

      // Descuento FEFO sobre lotes activos del producto
      let restantePorDescontar = det.cantidad;
      const lotesRes = await client.query(
        `SELECT id, cantidad
         FROM lotes_productos
         WHERE producto_id = $1 AND cantidad > 0
         ORDER BY fecha_vencimiento ASC, id ASC
         FOR UPDATE`,
        [det.producto_id]
      );

      for (const lote of lotesRes.rows) {
        if (restantePorDescontar <= 0) break;
        const cantLote = Number(lote.cantidad ?? 0);
        const aDescontar = Math.min(cantLote, restantePorDescontar);

        await client.query(
          `UPDATE lotes_productos
           SET cantidad = cantidad - $1
           WHERE id = $2`,
          [aDescontar, lote.id]
        );

        restantePorDescontar -= aDescontar;
      }
    }

    await client.query('COMMIT');

    return res.status(201).json({
      venta,
      items: detallesPreparados,
    });
  } catch (error: any) {
    try {
      await client.query('ROLLBACK');
    } catch {
      // Ignorar error secundario
    }
    console.error('Error al registrar venta:', error);
    return res.status(500).json({
      mensaje: 'Error al registrar la venta',
      detalle: error?.message || String(error),
    });
  } finally {
    client.release();
  }
};

export const obtenerVentas = async (req: Request, res: Response) => {
  try {
    const fechaParam =
      typeof req.query.fecha === 'string' && req.query.fecha.trim()
        ? req.query.fecha.trim()
        : null;

    const filtroFechaSql = fechaParam
      ? `WHERE ((v.fecha_venta AT TIME ZONE 'UTC') AT TIME ZONE 'America/Argentina/Cordoba')::date = $1::date`
      : `WHERE ((v.fecha_venta AT TIME ZONE 'UTC') AT TIME ZONE 'America/Argentina/Cordoba')::date = (NOW() AT TIME ZONE 'America/Argentina/Cordoba')::date`;

    const params = fechaParam ? [fechaParam] : [];

    const ventasRes = await query(
      `SELECT
          v.id,
          v.total,
          COALESCE(v.monto_obra_social, 0)::numeric(12,2) AS monto_obra_social,
          COALESCE(v.monto_paciente, v.total)::numeric(12,2) AS monto_paciente,
          COALESCE(v.monto_devuelto, 0)::numeric(12,2) AS monto_devuelto,
          COALESCE(v.estado, 'COMPLETADA') AS estado,
          v.motivo_devolucion,
          v.cliente_id,
          c.nombre_completo AS cliente_nombre,
          v.obra_social_id,
          os.nombre AS obra_social_nombre,
          v.numero_afiliado,
          v.numero_receta,
          v.metodo_pago,
          v.cae,
          v.fecha_venta
       FROM ventas v
       LEFT JOIN clientes c ON c.id = v.cliente_id
       LEFT JOIN obras_sociales os ON os.id = v.obra_social_id
       ${filtroFechaSql}
       ORDER BY v.id DESC`,
      params
    );

    const resumenRes = await query(
      `SELECT
          COALESCE(v.metodo_pago, 'EFECTIVO') AS metodo_pago,
          COUNT(*)::int AS cantidad_ventas,
          COALESCE(
            SUM(GREATEST(0, COALESCE(v.monto_paciente, v.total) - COALESCE(v.monto_devuelto, 0))),
            0
          )::numeric(12,2) AS total_cobrado
       FROM ventas v
       ${filtroFechaSql}
         AND COALESCE(v.estado, 'COMPLETADA') <> 'ANULADA'
       GROUP BY COALESCE(v.metodo_pago, 'EFECTIVO')
       ORDER BY total_cobrado DESC`,
      params
    );

    const totalGeneralRes = await query(
      `SELECT
          COUNT(*)::int AS cantidad_ventas,
          COALESCE(
            SUM(GREATEST(0, COALESCE(v.monto_paciente, v.total) - COALESCE(v.monto_devuelto, 0))),
            0
          )::numeric(12,2) AS total_general,
          COALESCE(SUM(COALESCE(v.monto_obra_social, 0)), 0)::numeric(12,2) AS total_obra_social
       FROM ventas v
       ${filtroFechaSql}
         AND COALESCE(v.estado, 'COMPLETADA') <> 'ANULADA'`,
      params
    );

    const ventas = ventasRes.rows;
    const ventaIds = ventas.map((v: any) => Number(v.id));

    const detallesPorVenta: Record<number, any[]> = {};

    if (ventaIds.length > 0) {
      const detRes = await query(
        `SELECT
            dv.id,
            dv.venta_id,
            dv.producto_id,
            p.descripcion,
            p.codigo_barras,
            dv.cantidad,
            COALESCE(dv.cantidad_devuelta, 0)::int AS cantidad_devuelta,
            dv.precio_unitario,
            dv.subtotal,
            COALESCE(dv.porcentaje_cobertura, 0)::numeric(5,2) AS porcentaje_cobertura,
            COALESCE(dv.monto_cubierto, 0)::numeric(12,2) AS monto_cubierto,
            COALESCE(dv.monto_paciente, dv.subtotal)::numeric(12,2) AS monto_paciente
         FROM detalle_ventas dv
         LEFT JOIN productos p ON p.id = dv.producto_id
         WHERE dv.venta_id = ANY($1::int[])
         ORDER BY dv.id ASC`,
        [ventaIds]
      );

      for (const row of detRes.rows) {
        const key = Number(row.venta_id);
        if (!detallesPorVenta[key]) {
          detallesPorVenta[key] = [];
        }
        detallesPorVenta[key].push(row);
      }
    }

    const ventasConDetalle = ventas.map((v: any) => ({
      ...v,
      items: detallesPorVenta[Number(v.id)] || [],
    }));

    return res.json({
      fecha: fechaParam || 'HOY',
      resumen_general: totalGeneralRes.rows[0] || {
        cantidad_ventas: 0,
        total_general: 0,
        total_obra_social: 0
      },
      por_medio_pago: resumenRes.rows,
      ventas: ventasConDetalle,
    });
  } catch (error: any) {
    console.error('Error al obtener ventas:', error);
    return res.status(500).json({
      mensaje: 'Error al obtener el historial de ventas',
      detalle: error?.message || String(error),
    });
  }
};

export const devolverVenta = async (req: Request, res: Response) => {
  const ventaId = Number(req.params.id);
  const motivo = req.body?.motivo ? String(req.body.motivo).trim() : null;
  const itemsSolicitados: {
    detalle_venta_id?: number;
    producto_id?: number;
    cantidad: number;
  }[] | undefined = Array.isArray(req.body?.items) ? req.body.items : undefined;

  if (!Number.isInteger(ventaId) || ventaId <= 0) {
    return res.status(400).json({ mensaje: 'ID de venta inválido' });
  }

  const client = await pool.connect();

  try {
    await client.query('BEGIN');

    const ventaRes = await client.query(
      'SELECT * FROM ventas WHERE id = $1 FOR UPDATE',
      [ventaId]
    );

    if (ventaRes.rows.length === 0) {
      await client.query('ROLLBACK');
      return res.status(404).json({ mensaje: 'Venta no encontrada' });
    }

    const venta = ventaRes.rows[0];
    if (String(venta.estado || '').toUpperCase() === 'ANULADA') {
      await client.query('ROLLBACK');
      return res.status(400).json({ mensaje: 'La venta ya se encuentra anulada' });
    }

    const detRes = await client.query(
      `SELECT
          id,
          producto_id,
          cantidad,
          COALESCE(cantidad_devuelta, 0)::int AS cantidad_devuelta,
          COALESCE(monto_paciente, subtotal)::numeric(12,2) AS monto_paciente
       FROM detalle_ventas
       WHERE venta_id = $1
       ORDER BY id ASC
       FOR UPDATE`,
      [ventaId]
    );

    if (detRes.rows.length === 0) {
      await client.query('ROLLBACK');
      return res.status(400).json({ mensaje: 'La venta no tiene ítems para devolver' });
    }

    let montoDevueltoOperacion = 0;

    for (const det of detRes.rows) {
      const pendiente = Number(det.cantidad) - Number(det.cantidad_devuelta);
      if (pendiente <= 0) continue;

      let cantDevolver = 0;
      if (!itemsSolicitados || itemsSolicitados.length === 0) {
        cantDevolver = pendiente;
      } else {
        const match = itemsSolicitados.find(
          (x) =>
            (x.detalle_venta_id && Number(x.detalle_venta_id) === Number(det.id)) ||
            (x.producto_id && Number(x.producto_id) === Number(det.producto_id))
        );
        cantDevolver = match ? Number(match.cantidad) : 0;
      }

      if (!Number.isInteger(cantDevolver) || cantDevolver < 0 || cantDevolver > pendiente) {
        await client.query('ROLLBACK');
        return res.status(400).json({
          mensaje: `Cantidad a devolver inválida para ítem #${det.id}. Máximo disponible: ${pendiente}`
        });
      }

      if (cantDevolver === 0) continue;

      await client.query(
        `UPDATE detalle_ventas
         SET cantidad_devuelta = COALESCE(cantidad_devuelta, 0) + $1
         WHERE id = $2`,
        [cantDevolver, det.id]
      );

      const updProd = await client.query(
        `UPDATE productos
         SET stock_actual = COALESCE(stock_actual, 0) + $1
         WHERE id = $2
         RETURNING stock_actual, stock_minimo`,
        [cantDevolver, det.producto_id]
      );

      // Reingresar al lote más próximo a vencer que tenga ese producto
      const loteRes = await client.query(
        `SELECT id
         FROM lotes_productos
         WHERE producto_id = $1
         ORDER BY fecha_vencimiento ASC, id ASC
         LIMIT 1
         FOR UPDATE`,
        [det.producto_id]
      );

      if (loteRes.rows.length > 0) {
        await client.query(
          'UPDATE lotes_productos SET cantidad = cantidad + $1 WHERE id = $2',
          [cantDevolver, loteRes.rows[0].id]
        );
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

      const unitarioPaciente =
        Number(det.cantidad) > 0
          ? Number(det.monto_paciente) / Number(det.cantidad)
          : 0;
      montoDevueltoOperacion = Number(
        (montoDevueltoOperacion + unitarioPaciente * cantDevolver).toFixed(2)
      );
    }

    const sumRes = await client.query(
      `SELECT
          COALESCE(SUM(cantidad), 0)::int AS total_cant,
          COALESCE(SUM(COALESCE(cantidad_devuelta, 0)), 0)::int AS total_dev
       FROM detalle_ventas
       WHERE venta_id = $1`,
      [ventaId]
    );

    const totalCant = Number(sumRes.rows[0]?.total_cant ?? 0);
    const totalDev = Number(sumRes.rows[0]?.total_dev ?? 0);
    const nuevoEstado =
      totalDev >= totalCant ? 'ANULADA' : totalDev > 0 ? 'DEVUELTA_PARCIAL' : 'COMPLETADA';

    const nuevoMontoDevuelto = Number(
      (Number(venta.monto_devuelto ?? 0) + montoDevueltoOperacion).toFixed(2)
    );

    const updVenta = await client.query(
      `UPDATE ventas
       SET estado = $1,
           monto_devuelto = $2,
           motivo_devolucion = COALESCE($3, motivo_devolucion),
           fecha_devolucion = NOW()
       WHERE id = $4
       RETURNING *`,
      [nuevoEstado, nuevoMontoDevuelto, motivo, ventaId]
    );

    await client.query('COMMIT');

    return res.json({
      venta: updVenta.rows[0],
      monto_devuelto_operacion: montoDevueltoOperacion
    });
  } catch (error: any) {
    try {
      await client.query('ROLLBACK');
    } catch {
      // Ignorar error secundario
    }
    console.error('Error al devolver/anular venta:', error);
    return res.status(500).json({
      mensaje: 'Error al procesar la devolución de la venta',
      detalle: error?.message || String(error)
    });
  } finally {
    client.release();
  }
};