import { supabase } from './supabase';
import { CONFIG_DOCUMENTOS } from './config-documentos';

export type Sesion = {
  idUsuario: string;
  idNegocio: string;
  rol: string;
  nombre: string;
  correo: string;
};

// Traduce errores comunes de Supabase Auth a mensajes claros en español.
export function traducirErrorAuth(mensaje?: string): string {
  const texto = (mensaje ?? '').toLowerCase();
  if (texto.includes('invalid login credentials')) {
    return 'Correo o clave incorrectos. Revisa tus datos e intenta nuevamente.';
  }
  if (texto.includes('email not confirmed')) {
    return 'Tu correo aún no ha sido confirmado. Revisa tu bandeja de entrada.';
  }
  if (texto.includes('too many requests') || texto.includes('rate limit')) {
    return 'Demasiados intentos seguidos. Espera unos minutos antes de volver a intentar.';
  }
  if (texto.includes('password should be at least') || texto.includes('weak_password')) {
    return 'La clave debe tener al menos 8 caracteres.';
  }
  if (texto.includes('same_password') || texto.includes('different from the old password')) {
    return 'La nueva clave debe ser distinta a la actual.';
  }
  if (texto.includes('session_not_found') || texto.includes('jwt expired') || texto.includes('refresh_token')) {
    return 'Tu sesión venció. Inicia sesión nuevamente.';
  }
  if (texto.includes('network') || texto.includes('failed to fetch')) {
    return 'No pudimos conectar con el servidor. Revisa tu conexión a internet.';
  }
  return mensaje || 'Ocurrió un problema al validar tu sesión. Intenta nuevamente.';
}

// Devuelve quién está usando la app si su sesión y cuenta siguen activas.
export async function obtenerSesion(): Promise<Sesion | null> {
  const { data: { user }, error: errorAuth } = await supabase.auth.getUser();
  if (errorAuth || !user) return null;

  const { data, error } = await supabase
    .from('usuario')
    .select('id_negocio, rol, nombre, correo, activo')
    .eq('id', user.id)
    .eq('activo', true)
    .maybeSingle();

  if (error || !data) return null;

  return {
    idUsuario: user.id,
    idNegocio: data.id_negocio,
    rol: data.rol,
    nombre: data.nombre,
    correo: data.correo,
  };
}

// Verifica si el usuario actual ya aceptó las versiones vigentes de Términos y Privacidad.
export async function tieneAceptacionVigente(idUsuario: string): Promise<boolean> {
  const { data, error } = await supabase
    .from('aceptacion_documentos')
    .select('id')
    .eq('id_usuario', idUsuario)
    .eq('version_terminos', CONFIG_DOCUMENTOS.versionTerminos)
    .eq('version_privacidad', CONFIG_DOCUMENTOS.versionPrivacidad)
    .limit(1)
    .maybeSingle();

  if (error) return false;
  return Boolean(data);
}
