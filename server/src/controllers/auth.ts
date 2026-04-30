import { Request, Response } from 'express';
import * as argon2 from 'argon2';
import jwt from 'jsonwebtoken';
import crypto from 'crypto';
import { prisma } from '../db/prisma';
import { formatError } from '../utils/errors';
import { AuthResponse } from '@p2p/shared';

const generateAccessToken = (user: any) => {
  return jwt.sign({ id: user.id, email: user.email }, process.env.JWT_SECRET as string, { expiresIn: '15m' });
};

const generateRefreshTokenString = () => crypto.randomBytes(40).toString('hex');

export const register = async (req: Request, res: Response): Promise<any> => {
  try {
    const { email, password } = req.body;
    if (!email || !password) return res.status(400).json(formatError('BAD_REQUEST', 'Email and password are required'));

    const existing = await prisma.user.findUnique({ where: { email } });
    if (existing) return res.status(409).json(formatError('CONFLICT', 'User already exists'));

    const passwordHash = await argon2.hash(password);
    const user = await prisma.user.create({
      data: { email, passwordHash },
    });

    res.status(201).json({ message: 'User registered successfully' });
  } catch (err) {
    res.status(500).json(formatError('SERVER_ERROR', 'Failed to register expected params'));
  }
};

export const login = async (req: Request, res: Response): Promise<any> => {
  try {
    const { email, password } = req.body;
    if (!email || !password) return res.status(400).json(formatError('BAD_REQUEST', 'Email and password are required'));

    const user = await prisma.user.findUnique({ where: { email } });
    if (!user || !(await argon2.verify(user.passwordHash, password))) {
      return res.status(401).json(formatError('UNAUTHORIZED', 'Invalid email or password'));
    }

    const accessToken = generateAccessToken(user);
    const refreshTokenString = generateRefreshTokenString();
    
    // 7 days
    const expiresAt = new Date();
    expiresAt.setDate(expiresAt.getDate() + 7);

    await prisma.refreshToken.create({
      data: {
        token: refreshTokenString,
        userId: user.id,
        expiresAt
      }
    });

    res.cookie('refreshToken', refreshTokenString, {
      httpOnly: true,
      secure: process.env.NODE_ENV === 'production',
      sameSite: 'strict',
      maxAge: 7 * 24 * 60 * 60 * 1000,
    });

    const response: AuthResponse = {
      user: { id: user.id, email: user.email, plan: user.plan as any },
      accessToken,
    };
    res.status(200).json(response);
  } catch (err) {
    res.status(500).json(formatError('SERVER_ERROR', 'Login failed'));
  }
};

export const refresh = async (req: Request, res: Response): Promise<any> => {
  const { refreshToken } = req.cookies;
  if (!refreshToken) return res.status(401).json(formatError('NO_TOKEN', 'Refresh token not found'));

  try {
    const existingToken = await prisma.refreshToken.findUnique({
      where: { token: refreshToken },
      include: { user: true }
    });

    if (!existingToken) return res.status(401).json(formatError('INVALID_TOKEN', 'Session not found'));

    if (existingToken.isRevoked) {
      // Token reuse detected. Revoke family!
      await prisma.refreshToken.updateMany({
        where: { userId: existingToken.userId },
        data: { isRevoked: true }
      });
      res.clearCookie('refreshToken');
      return res.status(401).json(formatError('MALICIOUS_ACTIVITY', 'Token reuse intercepted. All sessions revoked.'));
    }

    if (new Date() > existingToken.expiresAt) {
      res.clearCookie('refreshToken');
      return res.status(401).json(formatError('EXPIRED_TOKEN', 'Refresh token has expired'));
    }

    const newRefreshTokenString = generateRefreshTokenString();
    const expiresAt = new Date();
    expiresAt.setDate(expiresAt.getDate() + 7);

    // Transaction safety for token rotation
    await prisma.$transaction([
      prisma.refreshToken.update({
        where: { id: existingToken.id },
        data: { isRevoked: true, replacedByToken: newRefreshTokenString }
      }),
      prisma.refreshToken.create({
        data: {
          token: newRefreshTokenString,
          userId: existingToken.userId,
          expiresAt
        }
      })
    ]);

    const accessToken = generateAccessToken(existingToken.user);

    res.cookie('refreshToken', newRefreshTokenString, {
      httpOnly: true,
      secure: process.env.NODE_ENV === 'production',
      sameSite: 'strict',
      maxAge: 7 * 24 * 60 * 60 * 1000,
    });

    const response: AuthResponse = {
      user: { id: existingToken.user.id, email: existingToken.user.email, plan: existingToken.user.plan as any },
      accessToken,
    };
    res.status(200).json(response);
  } catch (err) {
    res.status(500).json(formatError('SERVER_ERROR', 'Could not refresh token'));
  }
};
