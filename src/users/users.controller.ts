// src/users/users.controller.ts
import type { Request, Response, NextFunction } from 'express';
import { Router } from 'express';
import Joi from 'joi';
import { Role } from '../_helpers/role';
import { validateRequest } from '../_middleware/validateRequest';
import { userService } from './user.service';
import { authorize, optionalAuth, selfOrAdmin, signToken, AuthRequest } from '../_middleware/authorize';

const router = Router();


// Public: log in, and sign up (sign-up always creates a regular User unless an Admin is creating the account).
router.post('/authenticate', authenticateHandler);
router.post('/', optionalAuth(), createSchema, create);

// Signed in: Admins see everyone; users can only see, edit or delete their own account.
router.get('/', authorize([Role.Admin]), getAll);
router.get('/:id', authorize(), selfOrAdmin, getById);
router.put('/:id', authorize(), selfOrAdmin, updateSchema, update);
router.delete('/:id', authorize(), selfOrAdmin, _delete);

export default router;


function getAll(req: Request, res: Response, next: NextFunction): void {
  userService.getAll()
    .then((users) => res.json(users))
    .catch(next);
}

function getById(req: Request, res: Response, next: NextFunction): void {
  userService.getById(Number(req.params.id))
    .then((user) => res.json(user))
    .catch(next);
}

function create(req: AuthRequest, res: Response, next: NextFunction): void {
  userService.create(req.body, { asAdmin: req.user?.role === Role.Admin })
    .then(() => res.json({ message: 'User created' }))
    .catch(next);
}

function update(req: AuthRequest, res: Response, next: NextFunction): void {
  // Only Admins can change roles.
  if (req.user?.role !== Role.Admin) delete req.body.role;
  userService.update(Number(req.params.id), req.body)
    .then(() => res.json({ message: 'User updated' }))
    .catch(next);
}

function _delete(req: Request, res: Response, next: NextFunction): void {
  userService.delete(Number(req.params.id))
    .then(() => res.json({ message: 'User deleted' }))
    .catch(next);
}

function authenticateHandler(req: Request, res: Response, next: NextFunction): void {
  const { email, password } = req.body;
  userService.authenticate(email, password)
    .then(user => res.json({ ...user, token: signToken(user) }))
    .catch(next);
}

function createSchema(req: Request, res: Response, next: NextFunction): void {
  const schema = Joi.object({
    title: Joi.string().required(),
    firstName: Joi.string().required(),
    lastName: Joi.string().required(),
    role: Joi.string().valid(Role.Admin, Role.User).default(Role.User),
    email: Joi.string().email().required(),
    password: Joi.string().min(6).required(),
    confirmPassword: Joi.string().valid(Joi.ref('password')).required(),
  });
  validateRequest(req, next, schema);
}

function updateSchema(req: Request, res: Response, next: NextFunction): void {
  const schema = Joi.object({
    title: Joi.string().empty(''),
    firstName: Joi.string().empty(''),
    lastName: Joi.string().empty(''),
    role: Joi.string().valid(Role.Admin, Role.User).empty(''),
    email: Joi.string().email().empty(''),
    password: Joi.string().min(6).empty(''),
    confirmPassword: Joi.string().valid(Joi.ref('password')).empty(''),
  }).with('password', 'confirmPassword');
  validateRequest(req, next, schema);
}