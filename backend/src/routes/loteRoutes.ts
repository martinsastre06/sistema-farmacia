import { Router } from 'express';
import {
  listarVencimientos,
  listarLotesPorProducto,
  crearLote
} from '../controllers/loteController';

const router = Router();

router.get('/vencimientos', listarVencimientos);
router.get('/producto/:productoId', listarLotesPorProducto);
router.post('/', crearLote);

export default router;