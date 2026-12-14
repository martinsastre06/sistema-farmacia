import { Request, Response } from 'express';
import { query } from '../db/connection';

export const listarFaltantes = async (_req: Request, res: Response) => {
  try {
    const registradosRes = await query(
      `SELECT
          f.id,
          f.producto_id,
          p.codigo_barras,
          p.troquel,
          p.descripcion,
          p.tipo_producto,
          p.stock_actual,
          p.stock_minimo,
          f.cantidad_sugerida,
          f.motivo,
          f.estado,
          f.nota,
          f.created_at
       FROM faltantes_drogueria f
       INNER JOIN productos p ON p.id = f.producto_id
       WHERE f.estado IN ('PENDIENTE', 'PEDIDO')
       ORDER BY
         CASE f.estado WHEN 'PENDIENTE' THEN 0 ELSE 1 END,
         p.stock_actual ASC,
         f.id DESC`
    );

    const stockCriticoSinRegistroRes = await query(
      `SELECT
          p.id AS producto_id,
          p.codigo_barras,
          p.troquel,
          p.descripcion,
          p.tipo_producto,
          p.stock_actual,
          p.stock_minimo,
          GREATEST(1, (COALESCE(p.stock_minimo, 5) * 2) - COALESCE(p.stock_actual, 0))::int AS cantidad_sugerida,
          CASE WHEN COALESCE(p.stock_actual, 0) <= 0 THEN 'SIN_STOCK' ELSE 'STOCK_BAJO' END AS motivo
       FROM productos p
       WHERE COALESCE(p.stock_actual, 0) <= COALESCE(p.stock_minimo, 5)
         AND NOT EXISTS (
           SELECT 1
           FROM faltantes_drogueria f
           WHERE f.producto_id = p.id AND f.estado IN ('PENDIENTE', 'PEDIDO')
         )
       ORDER BY p.stock_actual ASC, p.descripcion ASC`
    );

    return res.json({
      registrados: registradosRes.rows,
      sugeridos_stock: stockCriticoSinRegistroRes.rows
    });
  } catch (error) {
    console.error('Error al listar faltantes:', error);
    return res.status(500).json({ mensaje: 'Error al obtener la lista de faltantes' });
  }
};

export const crearFaltante = async (req: Request, res: Response) => {
  try {
    const prodId = Number(req.body.producto_id);
    const cantSug = Number(req.body.cantidad_sugerida ?? 1);
    const nota = req.body.nota ? String(req.body.nota).trim() : null;
    const motivoRaw = req.body.motivo ? String(req.body.motivo).trim().toUpperCase() : 'MANUAL';
    const motivo = ['SIN_STOCK', 'STOCK_BAJO', 'MANUAL'].includes(motivoRaw) ? motivoRaw : 'MANUAL';

    if (!Number.isInteger(prodId) || prodId <= 0) {
      return res.status(400).json({ mensaje: 'producto_id inválido' });
    }
    if (!Number.isInteger(cantSug) || cantSug <= 0) {
      return res.status(400).json({ mensaje: 'cantidad_sugerida debe ser un entero mayor a 0' });
    }

    const prodRes = await query('SELECT id FROM productos WHERE id = $1', [prodId]);
    if (prodRes.rows.length === 0) {
      return res.status(404).json({ mensaje: 'Producto no encontrado' });
    }

    const existente = await query(
      `SELECT id
       FROM faltantes_drogueria
       WHERE producto_id = $1 AND estado IN ('PENDIENTE', 'PEDIDO')
       LIMIT 1`,
      [prodId]
    );

    if (existente.rows.length > 0) {
      const upd = await query(
        `UPDATE faltantes_drogueria
         SET cantidad_sugerida = $1,
             nota = COALESCE($2, nota),
             updated_at = NOW()
         WHERE id = $3
         RETURNING *`,
        [cantSug, nota, existente.rows[0].id]
      );
      return res.status(200).json(upd.rows[0]);
    }

    const ins = await query(
      `INSERT INTO faltantes_drogueria (producto_id, cantidad_sugerida, motivo, estado, nota)
       VALUES ($1, $2, $3, 'PENDIENTE', $4)
       RETURNING *`,
      [prodId, cantSug, motivo, nota]
    );

    return res.status(201).json(ins.rows[0]);
  } catch (error) {
    console.error('Error al crear faltante:', error);
    return res.status(500).json({ mensaje: 'Error al registrar faltante' });
  }
};

export const actualizarEstadoFaltante = async (req: Request, res: Response) => {
  try {
    const id = Number(req.params.id);
    const estado = String(req.body.estado || '').trim().toUpperCase();

    if (!Number.isInteger(id) || id <= 0) {
      return res.status(400).json({ mensaje: 'ID de faltante inválido' });
    }
    if (!['PENDIENTE', 'PEDIDO', 'RESUELTO'].includes(estado)) {
      return res.status(400).json({ mensaje: 'Estado inválido' });
    }

    const upd = await query(
      `UPDATE faltantes_drogueria
       SET estado = $1, updated_at = NOW()
       WHERE id = $2
       RETURNING *`,
      [estado, id]
    );

    if (upd.rows.length === 0) {
      return res.status(404).json({ mensaje: 'Faltante no encontrado' });
    }

    return res.json(upd.rows[0]);
  } catch (error) {
    console.error('Error al actualizar estado de faltante:', error);
    return res.status(500).json({ mensaje: 'Error al actualizar faltante' });
  }
};