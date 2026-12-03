import { Component, OnInit, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { supabase } from '../supabase';
import { traducirErrorAuth } from '../sesion';

@Component({
  selector: 'app-cambiar-clave',
  imports: [FormsModule, RouterLink],
  templateUrl: './cambiar-clave.html',
  styleUrl: './cambiar-clave.css',
})
export class CambiarClave implements OnInit {
  nuevaClave = '';
  confirmacion = '';
  error = signal('');
  mensaje = signal('');
  guardando = signal(false);
  esRecuperacion = signal(false);

  constructor(private router: Router) {}

  async ngOnInit() {
    this.esRecuperacion.set(this.router.url.startsWith('/actualizar-clave'));
    const { data } = await supabase.auth.getSession();
    if (!data.session) {
      this.error.set('El enlace venció o no tienes una sesión activa. Solicita uno nuevo en el login.');
    }
  }

  async guardar() {
    this.error.set('');
    this.mensaje.set('');

    if (this.nuevaClave.length < 8) {
      this.error.set('La clave nueva debe tener al menos 8 caracteres.');
      return;
    }
    if (this.nuevaClave !== this.confirmacion) {
      this.error.set('Las claves no coinciden.');
      return;
    }

    this.guardando.set(true);
    const { error } = await supabase.auth.updateUser({ password: this.nuevaClave });
    this.guardando.set(false);

    if (error) {
      this.error.set(traducirErrorAuth(error.message));
      return;
    }

    this.nuevaClave = '';
    this.confirmacion = '';

    if (this.esRecuperacion()) {
      await supabase.auth.signOut();
      this.router.navigate(['/login'], { queryParams: { motivo: 'clave_actualizada' } });
      return;
    }

    this.mensaje.set('Tu clave se actualizó correctamente.');
  }
}
