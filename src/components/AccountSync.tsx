'use client';
import { useEffect } from 'react';
import { startSync } from '@/lib/client/account';
export default function AccountSync() { useEffect(startSync, []); return null; }
