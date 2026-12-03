import { createClient } from 'jsr:@supabase/supabase-js@2';

const cabeceras = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
  'Content-Type': 'application/json',
};

function responder(cuerpo: unknown, estado = 200) {
  return new Response(JSON.stringify(cuerpo), { status: estado, headers: cabeceras });
}

Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cabeceras });
  if (req.method !== 'POST') return responder({ error: 'Método no permitido' }, 405);

  const url = Deno.env.get('SUPABASE_URL')!;
  const anon = Deno.env.get('SUPABASE_ANON_KEY')!;
  const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
  const token = req.headers.get('Authorization') ?? '';

  // 1. Quién está llamando (con su propia sesión)
  const clienteUsuario = createClient(url, anon, {
    global: { headers: { Authorization: token } },
  });
  const { data: datosUsuario, error: errorUsuario } = await clienteUsuario.auth.getUser();
  if (errorUsuario || !datosUsuario.user) {
    return responder({ error: 'Sesión no válida' }, 401);
  }

  // 2. Cliente de administrador (solo vive en el servidor)
  const admin = createClient(url, serviceKey, {
    auth: { autoRefreshToken: false, persistSession: false },
  });

  // 3. Solo el dueño puede crear trabajadores
  const { data: dueno, error: errorDueno } = await admin
    .from('usuario')
    .select('id_negocio, rol')
    .eq('id', datosUsuario.user.id)
    .single();
  if (errorDueno || !dueno || dueno.rol !== 'dueno') {
    return responder({ error: 'Solo el dueño puede crear trabajadores' }, 403);
  }

  // 4. Revisar los datos
  let body: { correo?: string; clave?: string; nombre?: string; aceptaPrivacidad?: boolean };
  try {
    body = await req.json();
  } catch {
    return responder({ error: 'Datos inválidos' }, 400);
  }

  const correo = (body.correo ?? '').trim().toLowerCase();
  const clave = body.clave ?? '';
  const nombre = (body.nombre ?? '').trim();

  if (!correo.includes('@')) return responder({ error: 'Correo no válido' }, 400);
  if (clave.length < 8) return responder({ error: 'La clave debe tener al menos 8 caracteres' }, 400);
  if (!nombre) return responder({ error: 'Escribe el nombre del trabajador' }, 400);
  if (body.aceptaPrivacidad !== true) {
    return responder({ error: 'Debe aceptar el aviso de privacidad' }, 400);
  }

  // 5. Crear la cuenta en Auth
  const { data: creado, error: errorCrear } = await admin.auth.admin.createUser({
    email: correo,
    password: clave,
    email_confirm: true,
  });
  if (errorCrear || !creado.user) {
    return responder({ error: 'No pude crear la cuenta: ' + (errorCrear?.message ?? '') }, 400);
  }

  // 6. Asociarla al mismo negocio del dueño, como trabajador
  const { error: errorFila } = await admin.from('usuario').insert({
    id: creado.user.id,
    id_negocio: dueno.id_negocio,
    nombre,
    rol: 'trabajador',
    correo,
    activo: true,
  });
  if (errorFila) {
    // Si no se pudo guardar la fila, borra la cuenta para no dejar un usuario huérfano
    await admin.auth.admin.deleteUser(creado.user.id);
    return responder({ error: 'No pude guardar el trabajador: ' + errorFila.message }, 500);
  }

  return responder({ ok: true, id: creado.user.id });
});
