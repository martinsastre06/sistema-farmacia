import { Request, Response } from 'express';
import { query } from '../db/connection';

export const obtenerResumenReportes = async (req: Request, res: Response) => {
  try {
    const desdeParam =
      typeof req.query.desde === 'string' && req.query.desde.trim()
        ? req.query.desde.trim()
        : null;
    const hastaParam =
      typeof req.query.hasta === 'string' && req.query.hasta.trim()
        ? req.query.hasta.trim()
        : null;

    const rangoSql =
      desdeParam && hastaParam
        ? `((v.fecha_venta AT TIME ZONE 'UTC') AT TIME ZONE 'America/Argentina/Cordoba')::date BETWEEN $1::date AND $2::date`
        : `((v.fecha_venta AT TIME ZONE 'UTC') AT TIME ZONE 'America/Argentina/Cordoba')::date >= ((NOW() AT TIME ZONE 'America/Argentina/Cordoba')::date - INTERVAL '30 days')`;

    const params = desdeParam && hastaParam ? [desdeParam, hastaParam] : [];

    const totalesRes = await query(
      `SELECT
          COUNT(*)::int AS cantidad_ventas,
          COALESCE(SUM(v.total), 0)::numeric(12,2) AS total_bruto,
          COALESCE(SUM(COALESCE(v.monto_obra_social, 0)), 0)::numeric(12,2) AS total_obra_social,
          COALESCE(
            SUM(GREATEST(0, COALESCE(v.monto_paciente, v.total) - COALESCE(v.monto_devuelto, 0))),
            0
          )::numeric(12,2) AS total_cobrado_neto,
          COALESCE(SUM(COALESCE(v.monto_devuelto, 0)), 0)::numeric(12,2) AS total_devuelto
       FROM ventas v
       WHERE ${rangoSql}
         AND COALESCE(v.estado, 'COMPLETADA') <> 'ANULADA'`,
      params
    );

    const porRubroRes = await query(
      `SELECT
          COALESCE(p.tipo_producto, 'SIN_RUBRO') AS tipo_producto,
          COALESCE(SUM(dv.cantidad - COALESCE(dv.cantidad_devuelta, 0)), 0)::int AS unidades_vendidas,
          COALESCE(
            SUM((dv.cantidad - COALESCE(dv.cantidad_devuelta, 0)) * dv.precio_unitario),
            0
          )::numeric(12,2) AS monto_vendido,
          COALESCE(
            SUM((dv.cantidad - COALESCE(dv.cantidad_devuelta, 0)) * COALESCE(p.precio_costo, 0)),
            0
          )::numeric(12,2) AS costo_vendido
       FROM detalle_ventas dv
       INNER JOIN ventas v ON v.id = dv.venta_id
       LEFT JOIN productos p ON p.id = dv.producto_id
       WHERE ${rangoSql}
         AND COALESCE(v.estado, 'COMPLETADA') <> 'ANULADA'
       GROUP BY COALESCE(p.tipo_producto, 'SIN_RUBRO')
       ORDER BY monto_vendido DESC`,
      params
    );

    const topProductosRes = await query(
      `SELECT
          p.id AS producto_id,
          p.codigo_barras,
          p.descripcion,
          p.tipo_producto,
          COALESCE(SUM(dv.cantidad - COALESCE(dv.cantidad_devuelta, 0)), 0)::int AS unidades,
          COALESCE(
            SUM((dv.cantidad - COALESCE(dv.cantidad_devuelta, 0)) * dv.precio_unitario),
            0
          )::numeric(12,2) AS total_vendido
       FROM detalle_ventas dv
       INNER JOIN ventas v ON v.id = dv.venta_id
       INNER JOIN productos p ON p.id = dv.producto_id
       WHERE ${rangoSql}
         AND COALESCE(v.estado, 'COMPLETADA') <> 'ANULADA'
       GROUP BY p.id, p.codigo_barras, p.descripcion, p.tipo_producto
       HAVING COALESCE(SUM(dv.cantidad - COALESCE(dv.cantidad_devuelta, 0)), 0) > 0
       ORDER BY unidades DESC, total_vendido DESC
       LIMIT 10`,
      params
    );

    const stockValorizadoRes = await query(
      `SELECT
          COUNT(*)::int AS total_productos,
          COALESCE(SUM(GREATEST(0, COALESCE(stock_actual, 0))), 0)::int AS total_unidades,
          COALESCE(
            SUM(GREATEST(0, COALESCE(stock_actual, 0)) * COALESCE(precio_costo, 0)),
            0
          )::numeric(12,2) AS valor_costo,
          COALESCE(
            SUM(GREATEST(0, COALESCE(stock_actual, 0)) * COALESCE(precio_venta, 0)),
            0
          )::numeric(12,2) AS valor_venta
       FROM productos`
    );

    const auditoriaRes = await query(
      `SELECT *
       FROM auditoria_operaciones
       ORDER BY id DESC
       LIMIT 20`
    );

    return res.json({
      totales: totalesRes.rows[0] || {
        cantidad_ventas: 0,
        total_bruto: 0,
        total_obra_social: 0,
        total_cobrado_neto: 0,
        total_devuelto: 0
      },
      por_rubro: porRubroRes.rows,
      top_productos: topProductosRes.rows,
      stock_valorizado: stockValorizadoRes.rows[0] || {
        total_productos: 0,
        total_unidades: 0,
        valor_costo: 0,
        valor_venta: 0
      },
      auditoria: auditoriaRes.rows
    });
  } catch (error) {
    console.error('Error al generar reporte:', error);
    return res.status(500).json({ mensaje: 'Error al generar el reporte de gestión' });
  }
};