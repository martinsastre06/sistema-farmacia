import { Router } from 'express';
import {
  buscarProductos,
  crearProducto,
  ajustarStock,
  actualizarPrecioProducto,
  previsualizarListaPrecios,
  actualizarPreciosMasivos
} from '../controllers/pruductoController';

const router = Router();

router.get('/buscar', buscarProductos);
router.post('/', crearProducto);
router.patch('/:id/stock', ajustarStock);
router.patch('/:id/precio', actualizarPrecioProducto);
router.post('/previsualizar-lista', previsualizarListaPrecios);
router.post('/actualizar-precios', actualizarPreciosMasivos);

export default router;