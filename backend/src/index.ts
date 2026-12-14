import express from 'express';
import cors from 'cors';
import dotenv from 'dotenv';
import { query } from './db/connection';
import productosRoutes from './routes/productosRoutes';
import ventaRoutes from './routes/ventaRoutes';
import obraSocialRoutes from './routes/obrasocialRoutes';
import clienteRoutes from './routes/clienteRoutes';
import loteRoutes from './routes/loteRoutes';
import compraRoutes from './routes/compraRoutes';
import faltanteRoutes from './routes/faltanteRoutes';
import cierreCajaRoutes from './routes/cierreCajaRoutes';
import reporteRoutes from './routes/reporteRoutes';


dotenv.config();

const app = express();
const PORT = process.env.PORT || 4000;

app.use(cors());
app.use(express.json());

// Rutas de la API
app.use('/api/productos', productosRoutes);
app.use('/api/ventas', ventaRoutes);
app.use('/api/obras-sociales', obraSocialRoutes);
app.use('/api/clientes', clienteRoutes);
app.use('/api/lotes', loteRoutes);
app.use('/api/compras', compraRoutes);
app.use('/api/faltantes', faltanteRoutes);
app.use('/api/cierres-caja', cierreCajaRoutes);
app.use('/api/reportes', reporteRoutes);

// Ruta de prueba
app.get('/api/health', async (req, res) => {
  try {
    const result = await query('SELECT NOW()');
    res.json({
      status: 'ok',
      mensaje: 'Servidor y Base de Datos conectados correctamente',
      hora_db: result.rows[0].now
    });
  } catch (error) {
    console.error('Error al conectar con PostgreSQL:', error);
    res.status(500).json({ status: 'error', mensaje: 'Error al conectar con la BD' });
  }
});

app.listen(PORT, () => {
  console.log(`🚀 Servidor ejecutándose en http://localhost:${PORT}`);
});