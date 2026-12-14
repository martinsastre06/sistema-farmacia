import { Request, Response } from 'express';
import { pool, query } from '../db/connection';

const calcularMargenPct = (precioVenta: number, precioCosto: number) => {
  if (!Number.isFinite(precioVenta) || precioVenta <= 0 || !Number.isFinite(precioCosto)) {
    return null;
  }
  return Number((((precioVenta - precioCosto) / precioVenta) * 100).toFixed(2));
};

const enriquecerProducto = (prod: any) => ({
  ...prod,
  margen_pct: calcularMargenPct(Number(prod.precio_venta ?? 0), Number(prod.precio_costo ?? 0))
});

// Búsqueda por código de barras o descripción (Ideal para pistola lectora o buscador manual)
export const buscarProductos = async (req: Request, res: Response) => {
  try {
    const { q } = req.query; // Query param de búsqueda: /api/productos/buscar?q=7791234

    if (!q) {
      return res.status(400).json({ mensaje: 'Debe ingresar un término de búsqueda' });
    }

    const sql = `
      SELECT * FROM productos
      WHERE codigo_barras = $1
         OR troquel = $1
         OR descripcion ILIKE $2
      LIMIT 20
    `;

    const result = await query(sql, [q as string, `%${q}%`]);
    res.json(result.rows.map(enriquecerProducto));
  } catch (error) {
    console.error('Error al buscar producto:', error);
    res.status(500).json({ mensaje: 'Error interno del servidor' });
  }
};

// Alta rápida de producto (Perfumería / Manual / Regalería)
export const crearProducto = async (req: Request, res: Response) => {
  try {
    const {
      codigo_barras,
      troquel,
      descripcion,
      tipo_producto,
      origen_precio,
      precio_costo,
      alicuota_iva,
      precio_venta,
      stock_actual,
      stock_minimo
    } = req.body;

    const sql = `
      INSERT INTO productos (
        codigo_barras, troquel, descripcion, tipo_producto,
        origen_precio, precio_costo, alicuota_iva, precio_venta,
        stock_actual, stock_minimo
      )
      VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)
      RETURNING *
    `;

    const values = [
      codigo_barras,
      troquel || null,
      descripcion,
      tipo_producto || 'PERFUMERIA',
      origen_precio || 'MANUAL',
      precio_costo || 0,
      alicuota_iva || 21.00,
      precio_venta,
      Number.isFinite(Number(stock_actual)) ? Number(stock_actual) : 0,
      Number.isFinite(Number(stock_minimo)) ? Number(stock_minimo) : 5
    ];

    const result = await query(sql, values);
    res.status(201).json(enriquecerProducto(result.rows[0]));
  } catch (error) {
    console.error('Error al crear producto:', error);
    res.status(500).json({ mensaje: 'Error al registrar el producto' });
  }
};

// Ajuste / ingreso rápido de stock por ID
export const ajustarStock = async (req: Request, res: Response) => {
  try {
    const id = Number(req.params.id);
    const { delta } = req.body; // Ej: +10 para sumar mercadería, -1 para corregir

    if (!Number.isInteger(id) || id <= 0) {
      return res.status(400).json({ mensaje: 'ID de producto inválido' });
    }

    if (!Number.isInteger(Number(delta)) || Number(delta) === 0) {
      return res.status(400).json({ mensaje: 'El ajuste (delta) debe ser un número entero distinto de 0' });
    }

    const ajuste = Number(delta);

    const checkRes = await query(
      'SELECT id, descripcion, stock_actual FROM productos WHERE id = $1',
      [id]
    );

    if (checkRes.rows.length === 0) {
      return res.status(404).json({ mensaje: 'Producto no encontrado' });
    }

    const stockActual = Number(checkRes.rows[0].stock_actual ?? 0);
    if (stockActual + ajuste < 0) {
      return res.status(400).json({
        mensaje: `El stock no puede quedar negativo (actual: ${stockActual}, ajuste: ${ajuste})`
      });
    }

    const result = await query(
      `UPDATE productos
       SET stock_actual = stock_actual + $1
       WHERE id = $2
       RETURNING *`,
      [ajuste, id]
    );

    res.json(enriquecerProducto(result.rows[0]));
  } catch (error) {
    console.error('Error al ajustar stock:', error);
    res.status(500).json({ mensaje: 'Error al actualizar el stock' });
  }
};

// Actualización de costo, IVA y precio de venta por ID + historial
export const actualizarPrecioProducto = async (req: Request, res: Response) => {
  const client = await pool.connect();

  try {
    const id = Number(req.params.id);
    const { precio_costo, alicuota_iva, precio_venta, origen_precio } = req.body;

    if (!Number.isInteger(id) || id <= 0) {
      return res.status(400).json({ mensaje: 'ID de producto inválido' });
    }

    const precioVentaNum = Number(precio_venta);
    if (!Number.isFinite(precioVentaNum) || precioVentaNum < 0) {
      return res.status(400).json({ mensaje: 'El precio de venta debe ser un número válido mayor o igual a 0' });
    }

    const costoNum =
      precio_costo !== undefined && precio_costo !== null && precio_costo !== ''
        ? Number(precio_costo)
        : null;

    if (costoNum !== null && (!Number.isFinite(costoNum) || costoNum < 0)) {
      return res.status(400).json({ mensaje: 'El precio de costo debe ser un número válido mayor o igual a 0' });
    }

    const ivaNum =
      alicuota_iva !== undefined && alicuota_iva !== null && alicuota_iva !== ''
        ? Number(alicuota_iva)
        : null;

    await client.query('BEGIN');

    const actualRes = await client.query(
      'SELECT * FROM productos WHERE id = $1 FOR UPDATE',
      [id]
    );

    if (actualRes.rows.length === 0) {
      await client.query('ROLLBACK');
      return res.status(404).json({ mensaje: 'Producto no encontrado' });
    }

    const prodAnterior = actualRes.rows[0];
    const ventaNuevaRedondeada = Number(precioVentaNum.toFixed(2));
    const costoNuevoRedondeado =
      costoNum !== null ? Number(costoNum.toFixed(2)) : Number(prodAnterior.precio_costo ?? 0);

    const result = await client.query(
      `UPDATE productos
       SET
         precio_venta = $1,
         precio_costo = COALESCE($2, precio_costo),
         alicuota_iva = COALESCE($3, alicuota_iva),
         origen_precio = COALESCE($4, origen_precio)
       WHERE id = $5
       RETURNING *`,
      [
        ventaNuevaRedondeada,
        costoNum !== null ? costoNuevoRedondeado : null,
        ivaNum !== null && Number.isFinite(ivaNum) ? ivaNum : null,
        origen_precio || 'MANUAL',
        id
      ]
    );

    await client.query(
      `INSERT INTO historial_precios (
         producto_id, codigo_barras, descripcion, origen_cambio,
         costo_anterior, costo_nuevo, venta_anterior, venta_nuevo
       )
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8)`,
      [
        id,
        prodAnterior.codigo_barras,
        prodAnterior.descripcion,
        origen_precio || 'MANUAL',
        Number(prodAnterior.precio_costo ?? 0),
        costoNuevoRedondeado,
        Number(prodAnterior.precio_venta ?? 0),
        ventaNuevaRedondeada
      ]
    );

    await client.query('COMMIT');

    return res.json(enriquecerProducto(result.rows[0]));
  } catch (error) {
    try {
      await client.query('ROLLBACK');
    } catch {
      // Ignorar error secundario
    }
    console.error('Error al actualizar precio:', error);
    return res.status(500).json({ mensaje: 'Error al actualizar el precio del producto' });
  } finally {
    client.release();
  }
};

// Previsualización de lista de precios antes de aplicar
export const previsualizarListaPrecios = async (req: Request, res: Response) => {
  try {
    const items = Array.isArray(req.body?.items) ? req.body.items : [];
    if (items.length === 0) {
      return res.status(400).json({ mensaje: 'Debe enviar al menos un ítem en la lista' });
    }

    const codigos = Array.from(
      new Set(
        items
          .map((it: any) => String(it?.codigo_barras || '').trim())
          .filter(Boolean)
      )
    );

    const prodRes = await query(
      `SELECT id, codigo_barras, descripcion, precio_costo, precio_venta
       FROM productos
       WHERE codigo_barras = ANY($1::text[])`,
      [codigos]
    );

    const porCodigo = new Map(
      prodRes.rows.map((p: any) => [String(p.codigo_barras).trim(), p])
    );

    const filas = items.map((it: any) => {
      const cod = String(it?.codigo_barras || '').trim();
      const prod = porCodigo.get(cod);
      const ventaNueva = Number(it?.precio_venta);
      const costoNuevo =
        it?.precio_costo !== undefined &&
        it?.precio_costo !== null &&
        String(it?.precio_costo).trim() !== '' &&
        !Number.isNaN(Number(it.precio_costo))
          ? Number(it.precio_costo)
          : prod
          ? Number(prod.precio_costo ?? 0)
          : null;

      if (!prod) {
        return {
          codigo_barras: cod,
          encontrado: false,
          descripcion: null,
          venta_actual: null,
          venta_nueva: Number.isFinite(ventaNueva) ? Number(ventaNueva.toFixed(2)) : null,
          variacion_pct: null,
          costo_nuevo: costoNuevo
        };
      }

      const ventaActual = Number(prod.precio_venta ?? 0);
      const ventaNuevaFmt = Number.isFinite(ventaNueva) ? Number(ventaNueva.toFixed(2)) : ventaActual;
      const variacionPct =
        ventaActual > 0
          ? Number((((ventaNuevaFmt - ventaActual) / ventaActual) * 100).toFixed(2))
          : null;

      return {
        codigo_barras: cod,
        encontrado: true,
        producto_id: prod.id,
        descripcion: prod.descripcion,
        venta_actual: ventaActual,
        venta_nueva: ventaNuevaFmt,
        variacion_pct: variacionPct,
        costo_nuevo: costoNuevo
      };
    });

    return res.json({
      total_filas: filas.length,
      encontrados: filas.filter((f: any) => f.encontrado).length,
      no_encontrados: filas.filter((f: any) => !f.encontrado).length,
      filas
    });
  } catch (error) {
    console.error('Error al previsualizar lista:', error);
    return res.status(500).json({ mensaje: 'Error al previsualizar la lista de precios' });
  }
};

// Actualización masiva por porcentaje o por lista de códigos + historial
export const actualizarPreciosMasivos = async (req: Request, res: Response) => {
  const client = await pool.connect();

  try {
    const { modo, porcentaje, tipo_producto, items } = req.body;

    await client.query('BEGIN');

    if (modo === 'PORCENTAJE') {
      const pct = Number(porcentaje);
      if (!Number.isFinite(pct) || pct === 0) {
        await client.query('ROLLBACK');
        return res.status(400).json({ mensaje: 'El porcentaje debe ser un número distinto de 0' });
      }

      const factor = 1 + pct / 100;
      const tipoFiltro =
        tipo_producto && tipo_producto !== 'TODOS' ? String(tipo_producto) : null;

      const sql = tipoFiltro
        ? `UPDATE productos
           SET
             precio_venta = ROUND((precio_venta * $1)::numeric, 2),
             precio_costo = ROUND((precio_costo * $1)::numeric, 2),
             origen_precio = 'LISTA_MASIVA'
           WHERE tipo_producto = $2
           RETURNING id, codigo_barras, descripcion, precio_costo, precio_venta`
        : `UPDATE productos
           SET
             precio_venta = ROUND((precio_venta * $1)::numeric, 2),
             precio_costo = ROUND((precio_costo * $1)::numeric, 2),
             origen_precio = 'LISTA_MASIVA'
           RETURNING id, codigo_barras, descripcion, precio_costo, precio_venta`;

      const params = tipoFiltro ? [factor, tipoFiltro] : [factor];
      const result = await client.query(sql, params);

      for (const row of result.rows) {
        const ventaNueva = Number(row.precio_venta ?? 0);
        const costoNuevo = Number(row.precio_costo ?? 0);
        const ventaAnterior = factor !== 0 ? Number((ventaNueva / factor).toFixed(2)) : ventaNueva;
        const costoAnterior = factor !== 0 ? Number((costoNuevo / factor).toFixed(2)) : costoNuevo;

        await client.query(
          `INSERT INTO historial_precios (
             producto_id, codigo_barras, descripcion, origen_cambio,
             costo_anterior, costo_nuevo, venta_anterior, venta_nuevo
           )
           VALUES ($1, $2, $3, 'PORCENTAJE', $4, $5, $6, $7)`,
          [
            row.id,
            row.codigo_barras,
            row.descripcion,
            costoAnterior,
            costoNuevo,
            ventaAnterior,
            ventaNueva
          ]
        );
      }

      await client.query('COMMIT');
      return res.json({
        mensaje: `Actualización masiva (${pct > 0 ? '+' : ''}${pct}%) aplicada con éxito`,
        actualizados: result.rowCount ?? 0
      });
    }

    if (modo === 'LISTA') {
      if (!Array.isArray(items) || items.length === 0) {
        await client.query('ROLLBACK');
        return res.status(400).json({ mensaje: 'Debe enviar al menos un ítem en la lista' });
      }

      let actualizados = 0;
      const noEncontrados: string[] = [];

      for (const item of items) {
        const codigo = String(item?.codigo_barras || '').trim();
        const precioVenta = Number(item?.precio_venta);
        const precioCosto =
          item?.precio_costo !== undefined &&
          item?.precio_costo !== null &&
          String(item?.precio_costo).trim() !== ''
            ? Number(item.precio_costo)
            : null;

        if (!codigo || !Number.isFinite(precioVenta) || precioVenta < 0) {
          continue;
        }

        const prevRes = await client.query(
          `SELECT id, codigo_barras, descripcion, precio_costo, precio_venta
           FROM productos
           WHERE codigo_barras = $1
           FOR UPDATE`,
          [codigo]
        );

        if (prevRes.rows.length === 0) {
          noEncontrados.push(codigo);
          continue;
        }

        const prodAnt = prevRes.rows[0];
        const ventaNuevaFmt = Number(precioVenta.toFixed(2));
        const costoNuevoFmt =
          precioCosto !== null && Number.isFinite(precioCosto) && precioCosto >= 0
            ? Number(precioCosto.toFixed(2))
            : Number(prodAnt.precio_costo ?? 0);

        await client.query(
          `UPDATE productos
           SET
             precio_venta = $1,
             precio_costo = COALESCE($2, precio_costo),
             origen_precio = 'LISTA_PROVEEDOR'
           WHERE id = $3`,
          [
            ventaNuevaFmt,
            precioCosto !== null && Number.isFinite(precioCosto) && precioCosto >= 0
              ? costoNuevoFmt
              : null,
            prodAnt.id
          ]
        );

        await client.query(
          `INSERT INTO historial_precios (
             producto_id, codigo_barras, descripcion, origen_cambio,
             costo_anterior, costo_nuevo, venta_anterior, venta_nuevo
           )
           VALUES ($1, $2, $3, 'LISTA', $4, $5, $6, $7)`,
          [
            prodAnt.id,
            prodAnt.codigo_barras,
            prodAnt.descripcion,
            Number(prodAnt.precio_costo ?? 0),
            costoNuevoFmt,
            Number(prodAnt.precio_venta ?? 0),
            ventaNuevaFmt
          ]
        );

        actualizados += 1;
      }

      await client.query('COMMIT');
      return res.json({
        mensaje: `Lista procesada: ${actualizados} producto(s) actualizado(s)`,
        actualizados,
        no_encontrados: noEncontrados
      });
    }

    await client.query('ROLLBACK');
    return res.status(400).json({ mensaje: 'Modo de actualización masiva no válido (use PORCENTAJE o LISTA)' });
  } catch (error: any) {
    try {
      await client.query('ROLLBACK');
    } catch {
      // Ignorar error secundario
    }
    console.error('Error en actualización masiva de precios:', error);
    return res.status(500).json({
      mensaje: 'Error al aplicar la actualización masiva de precios',
      detalle: error?.message || String(error)
    });
  } finally {
    client.release();
  }
};