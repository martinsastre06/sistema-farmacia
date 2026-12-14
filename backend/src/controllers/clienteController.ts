import { Request, Response } from 'express';
import { pool, query } from '../db/connection';

export const buscarClientes = async (req: Request, res: Response) => {
  try {
    const q = typeof req.query.q === 'string' ? req.query.q.trim() : '';

    if (!q) {
      const result = await query(
        `SELECT
            c.id,
            c.nombre_completo,
            c.dni,
            c.telefono,
            c.obra_social_id,
            os.nombre AS obra_social_nombre,
            os.porcentaje_cobertura_default,
            c.numero_afiliado,
            c.notas,
            COALESCE(c.saldo_cuenta_corriente, 0)::numeric(12,2) AS saldo_cuenta_corriente
         FROM clientes c
         LEFT JOIN obras_sociales os ON os.id = c.obra_social_id
         WHERE c.activo = true
         ORDER BY c.id DESC
         LIMIT 20`
      );
      return res.json(result.rows);
    }

    const result = await query(
      `SELECT
          c.id,
          c.nombre_completo,
          c.dni,
          c.telefono,
          c.obra_social_id,
          os.nombre AS obra_social_nombre,
          os.porcentaje_cobertura_default,
          c.numero_afiliado,
          c.notas,
          COALESCE(c.saldo_cuenta_corriente, 0)::numeric(12,2) AS saldo_cuenta_corriente
       FROM clientes c
       LEFT JOIN obras_sociales os ON os.id = c.obra_social_id
       WHERE c.activo = true
         AND (
           c.nombre_completo ILIKE $1
           OR COALESCE(c.dni, '') ILIKE $1
           OR COALESCE(c.telefono, '') ILIKE $1
         )
       ORDER BY c.nombre_completo ASC
       LIMIT 20`,
      [`%${q}%`]
    );

    return res.json(result.rows);
  } catch (error) {
    console.error('Error al buscar clientes:', error);
    return res.status(500).json({ mensaje: 'Error al consultar clientes' });
  }
};

export const crearCliente = async (req: Request, res: Response) => {
  try {
    const {
      nombre_completo,
      dni,
      telefono,
      obra_social_id,
      numero_afiliado,
      notas
    } = req.body;

    const nombreLimpio = String(nombre_completo || '').trim();
    if (!nombreLimpio) {
      return res.status(400).json({ mensaje: 'El nombre completo del cliente es obligatorio' });
    }

    let osIdFinal: number | null = null;
    if (obra_social_id !== undefined && obra_social_id !== null && String(obra_social_id).trim() !== '') {
      const parsedId = Number(obra_social_id);
      if (!Number.isInteger(parsedId) || parsedId <= 0) {
        return res.status(400).json({ mensaje: 'obra_social_id inválido' });
      }
      osIdFinal = parsedId;
    }

    const insertRes = await query(
      `INSERT INTO clientes (
         nombre_completo, dni, telefono, obra_social_id, numero_afiliado, notas, saldo_cuenta_corriente
       )
       VALUES ($1, $2, $3, $4, $5, $6, 0)
       RETURNING id`,
      [
        nombreLimpio,
        dni ? String(dni).trim() : null,
        telefono ? String(telefono).trim() : null,
        osIdFinal,
        numero_afiliado ? String(numero_afiliado).trim() : null,
        notas ? String(notas).trim() : null
      ]
    );

    const nuevoId = insertRes.rows[0].id;
    const completoRes = await query(
      `SELECT
          c.id,
          c.nombre_completo,
          c.dni,
          c.telefono,
          c.obra_social_id,
          os.nombre AS obra_social_nombre,
          os.porcentaje_cobertura_default,
          c.numero_afiliado,
          c.notas,
          COALESCE(c.saldo_cuenta_corriente, 0)::numeric(12,2) AS saldo_cuenta_corriente
       FROM clientes c
       LEFT JOIN obras_sociales os ON os.id = c.obra_social_id
       WHERE c.id = $1`,
      [nuevoId]
    );

    return res.status(201).json(completoRes.rows[0]);
  } catch (error) {
    console.error('Error al crear cliente:', error);
    return res.status(500).json({ mensaje: 'Error al registrar el cliente' });
  }
};

export const registrarPagoCuentaCorriente = async (req: Request, res: Response) => {
  const clienteId = Number(req.params.id);
  const monto = Number(req.body?.monto);
  const medioPago = req.body?.medio_pago ? String(req.body.medio_pago).trim().toUpperCase() : 'EFECTIVO';
  const observacion = req.body?.observacion ? String(req.body.observacion).trim() : null;

  if (!Number.isInteger(clienteId) || clienteId <= 0) {
    return res.status(400).json({ mensaje: 'ID de cliente inválido' });
  }

  if (!Number.isFinite(monto) || monto <= 0) {
    return res.status(400).json({ mensaje: 'El monto del pago debe ser mayor a 0' });
  }

  const client = await pool.connect();

  try {
    await client.query('BEGIN');

    const cliRes = await client.query(
      `SELECT id, nombre_completo, COALESCE(saldo_cuenta_corriente, 0)::numeric(12,2) AS saldo
       FROM clientes
       WHERE id = $1
       FOR UPDATE`,
      [clienteId]
    );

    if (cliRes.rows.length === 0) {
      await client.query('ROLLBACK');
      return res.status(404).json({ mensaje: 'Cliente no encontrado' });
    }

    const saldoActual = Number(cliRes.rows[0].saldo ?? 0);
    const pagoRedondeado = Number(monto.toFixed(2));
    const nuevoSaldo = Number((saldoActual - pagoRedondeado).toFixed(2));

    await client.query(
      `UPDATE clientes
       SET saldo_cuenta_corriente = $1
       WHERE id = $2`,
      [nuevoSaldo, clienteId]
    );

    const movRes = await client.query(
      `INSERT INTO movimientos_cuenta_corriente (
         cliente_id, tipo_movimiento, monto, medio_pago, observacion
       )
       VALUES ($1, 'PAGO_CLIENTE', $2, $3, $4)
       RETURNING *`,
      [clienteId, -pagoRedondeado, medioPago, observacion]
    );

    await client.query('COMMIT');

    return res.status(201).json({
      cliente_id: clienteId,
      saldo_anterior: saldoActual,
      saldo_actual: nuevoSaldo,
      movimiento: movRes.rows[0]
    });
  } catch (error: any) {
    try {
      await client.query('ROLLBACK');
    } catch {
      // Ignorar error secundario
    }
    console.error('Error al registrar pago en cuenta corriente:', error);
    return res.status(500).json({ mensaje: 'Error al registrar el pago en cuenta corriente' });
  } finally {
    client.release();
  }
};

export const obtenerMovimientosCuentaCorriente = async (req: Request, res: Response) => {
  try {
    const clienteId = Number(req.params.id);
    if (!Number.isInteger(clienteId) || clienteId <= 0) {
      return res.status(400).json({ mensaje: 'ID de cliente inválido' });
    }

    const movRes = await query(
      `SELECT *
       FROM movimientos_cuenta_corriente
       WHERE cliente_id = $1
       ORDER BY id DESC
       LIMIT 50`,
      [clienteId]
    );

    return res.json(movRes.rows);
  } catch (error) {
    console.error('Error al obtener movimientos de cuenta corriente:', error);
    return res.status(500).json({ mensaje: 'Error al obtener movimientos' });
  }
};