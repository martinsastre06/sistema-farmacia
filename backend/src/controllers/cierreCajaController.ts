import { Request, Response } from 'express';
import { query } from '../db/connection';

const obtenerResumenPeriodoActual = async () => {
  const ultimoCierreRes = await query(
    `SELECT id, created_at
     FROM cierres_caja
     WHERE fecha_cierre = ((NOW() AT TIME ZONE 'America/Argentina/Cordoba')::date)
     ORDER BY id DESC
     LIMIT 1`
  );

  const desdeTimestamp = ultimoCierreRes.rows[0]?.created_at || null;

  const ventasRes = desdeTimestamp
    ? await query(
        `SELECT
            COUNT(*)::int AS cantidad_ventas,
            COALESCE(SUM(COALESCE(v.monto_paciente, v.total)), 0)::numeric(12,2) AS total_cobrado_paciente,
            COALESCE(SUM(COALESCE(v.monto_obra_social, 0)), 0)::numeric(12,2) AS total_obra_social,
            COALESCE(SUM(CASE WHEN COALESCE(v.metodo_pago, 'EFECTIVO') = 'EFECTIVO' THEN COALESCE(v.monto_paciente, v.total) ELSE 0 END), 0)::numeric(12,2) AS ventas_efectivo
         FROM ventas v
         WHERE v.fecha_venta > $1`,
        [desdeTimestamp]
      )
    : await query(
        `SELECT
            COUNT(*)::int AS cantidad_ventas,
            COALESCE(SUM(COALESCE(v.monto_paciente, v.total)), 0)::numeric(12,2) AS total_cobrado_paciente,
            COALESCE(SUM(COALESCE(v.monto_obra_social, 0)), 0)::numeric(12,2) AS total_obra_social,
            COALESCE(SUM(CASE WHEN COALESCE(v.metodo_pago, 'EFECTIVO') = 'EFECTIVO' THEN COALESCE(v.monto_paciente, v.total) ELSE 0 END), 0)::numeric(12,2) AS ventas_efectivo
         FROM ventas v
         WHERE ((v.fecha_venta AT TIME ZONE 'UTC') AT TIME ZONE 'America/Argentina/Cordoba')::date = (NOW() AT TIME ZONE 'America/Argentina/Cordoba')::date`
      );

  const row = ventasRes.rows[0] || {
    cantidad_ventas: 0,
    total_cobrado_paciente: 0,
    total_obra_social: 0,
    ventas_efectivo: 0
  };

  return {
    desde_ultimo_cierre: desdeTimestamp,
    cantidad_ventas: Number(row.cantidad_ventas ?? 0),
    total_cobrado_paciente: Number(row.total_cobrado_paciente ?? 0),
    total_obra_social: Number(row.total_obra_social ?? 0),
    ventas_efectivo: Number(row.ventas_efectivo ?? 0)
  };
};

export const listarCierresCaja = async (_req: Request, res: Response) => {
  try {
    const cierresRes = await query(
      `SELECT *
       FROM cierres_caja
       ORDER BY id DESC
       LIMIT 20`
    );

    const resumenActual = await obtenerResumenPeriodoActual();

    return res.json({
      resumen_actual: resumenActual,
      cierres: cierresRes.rows
    });
  } catch (error) {
    console.error('Error al listar cierres de caja:', error);
    return res.status(500).json({ mensaje: 'Error al obtener cierres de caja' });
  }
};

export const crearCierreCaja = async (req: Request, res: Response) => {
  try {
    const turnoRaw = String(req.body.turno || 'GENERAL').trim().toUpperCase();
    const turno = ['MANANA', 'TARDE', 'NOCHE', 'GENERAL'].includes(turnoRaw) ? turnoRaw : 'GENERAL';
    const efectivoInicial = Number(req.body.efectivo_inicial ?? 0);
    const efectivoContado = Number(req.body.efectivo_contado ?? 0);
    const observaciones = req.body.observaciones ? String(req.body.observaciones).trim() : null;

    if (!Number.isFinite(efectivoInicial) || efectivoInicial < 0) {
      return res.status(400).json({ mensaje: 'efectivo_inicial debe ser un número mayor o igual a 0' });
    }
    if (!Number.isFinite(efectivoContado) || efectivoContado < 0) {
      return res.status(400).json({ mensaje: 'efectivo_contado debe ser un número mayor o igual a 0' });
    }

    const resumen = await obtenerResumenPeriodoActual();
    const efectivoEsperado = Number((efectivoInicial + resumen.ventas_efectivo).toFixed(2));
    const diferenciaEfectivo = Number((efectivoContado - efectivoEsperado).toFixed(2));

    const ins = await query(
      `INSERT INTO cierres_caja (
         turno, efectivo_inicial, efectivo_esperado, efectivo_contado, diferencia_efectivo,
         total_cobrado_paciente, total_obra_social, cantidad_ventas, observaciones
       )
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
       RETURNING *`,
      [
        turno,
        efectivoInicial,
        efectivoEsperado,
        efectivoContado,
        diferenciaEfectivo,
        resumen.total_cobrado_paciente,
        resumen.total_obra_social,
        resumen.cantidad_ventas,
        observaciones
      ]
    );

    return res.status(201).json(ins.rows[0]);
  } catch (error) {
    console.error('Error al registrar cierre de caja:', error);
    return res.status(500).json({ mensaje: 'Error al registrar el cierre de caja' });
  }
};