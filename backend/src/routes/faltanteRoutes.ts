import { Router } from 'express';
import {
  listarFaltantes,
  crearFaltante,
  actualizarEstadoFaltante
} from '../controllers/faltanteController';

const router = Router();

router.get('/', listarFaltantes);
router.post('/', crearFaltante);
router.patch('/:id/estado', actualizarEstadoFaltante);

export default router;