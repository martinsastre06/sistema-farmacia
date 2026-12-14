import { Request, Response } from 'express';
import { query } from '../db/connection';

export const listarObrasSociales = async (_req: Request, res: Response) => {
  try {
    const result = await query(
      `SELECT id, nombre, codigo, porcentaje_cobertura_default, activa
       FROM obras_sociales
       WHERE activa = true
       ORDER BY nombre ASC`
    );
    return res.json(result.rows);
  } catch (error) {
    console.error('Error al listar obras sociales:', error);
    return res.status(500).json({ mensaje: 'Error al obtener las obras sociales' });
  }
};

export const crearObraSocial = async (req: Request, res: Response) => {
  try {
    const { nombre, codigo, porcentaje_cobertura_default } = req.body;
    const nombreLimpio = String(nombre || '').trim();

    if (!nombreLimpio) {
      return res.status(400).json({ mensaje: 'El nombre de la obra social es obligatorio' });
    }

    const pct = Number(porcentaje_cobertura_default ?? 40);
    if (!Number.isFinite(pct) || pct < 0 || pct > 100) {
      return res.status(400).json({ mensaje: 'El porcentaje de cobertura debe estar entre 0 y 100' });
    }

    const result = await query(
      `INSERT INTO obras_sociales (nombre, codigo, porcentaje_cobertura_default)
       VALUES ($1, $2, $3)
       RETURNING *`,
      [nombreLimpio, codigo ? String(codigo).trim() : null, Number(pct.toFixed(2))]
    );

    return res.status(201).json(result.rows[0]);
  } catch (error: any) {
    if (error?.code === '23505') {
      return res.status(409).json({ mensaje: 'Ya existe una obra social con ese nombre' });
    }
    console.error('Error al crear obra social:', error);
    return res.status(500).json({ mensaje: 'Error al registrar la obra social' });
  }
};