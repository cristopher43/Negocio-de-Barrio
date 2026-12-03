import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { supabase } from './supabase';
import { obtenerSesion, tieneAceptacionVigente } from './sesion';

// NOTA DE SEGURIDAD: Estos guards solo protegen la navegación y la interfaz en Angular
// (ocultan pantallas). La protección real de datos y operaciones vive en la base de datos
// mediante políticas RLS y funciones RPC SECURITY DEFINER (es_dueno_actual(), id_negocio_usuario_actual()).

// Deja pasar solo si hay sesión válida y el usuario está activo; si venció, redirige al login con aviso.
export const requiereSesion: CanActivateFn = async () => {
  const router = inject(Router);
  const { data } = await supabase.auth.getSession();
  if (!data.session) {
    return router.createUrlTree(['/login']);
  }

  const sesion = await obtenerSesion();
  if (!sesion) {
    await supabase.auth.signOut();
    return router.createUrlTree(['/login'], { queryParams: { motivo: 'sesion_vencida' } });
  }

  return true;
};

// Exige sesión activa y aceptación de las versiones vigentes de Términos y Privacidad.
export const requiereAceptacion: CanActivateFn = async () => {
  const router = inject(Router);
  const { data } = await supabase.auth.getSession();
  if (!data.session) {
    return router.createUrlTree(['/login']);
  }

  const sesion = await obtenerSesion();
  if (!sesion) {
    await supabase.auth.signOut();
    return router.createUrlTree(['/login'], { queryParams: { motivo: 'sesion_vencida' } });
  }

  const aceptado = await tieneAceptacionVigente(sesion.idUsuario);
  if (!aceptado) {
    return router.createUrlTree(['/antes-de-empezar']);
  }

  return true;
};

// Exige sesión activa, aceptación vigente y rol de dueño.
export const requiereDueno: CanActivateFn = async () => {
  const router = inject(Router);
  const { data } = await supabase.auth.getSession();
  if (!data.session) {
    return router.createUrlTree(['/login']);
  }

  const sesion = await obtenerSesion();
  if (!sesion) {
    await supabase.auth.signOut();
    return router.createUrlTree(['/login'], { queryParams: { motivo: 'sesion_vencida' } });
  }

  const aceptado = await tieneAceptacionVigente(sesion.idUsuario);
  if (!aceptado) {
    return router.createUrlTree(['/antes-de-empezar']);
  }

  if (sesion.rol !== 'dueno') {
    return router.createUrlTree(['/menu']);
  }

  return true;
};
