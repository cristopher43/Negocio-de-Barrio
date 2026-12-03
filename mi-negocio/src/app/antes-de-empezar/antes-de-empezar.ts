import { Component, OnInit, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { CONFIG_DOCUMENTOS } from '../config-documentos';
import { obtenerSesion, Sesion, tieneAceptacionVigente } from '../sesion';
import { supabase } from '../supabase';

@Component({
  selector: 'app-antes-de-empezar',
  imports: [FormsModule, RouterLink],
  templateUrl: './antes-de-empezar.html',
  styleUrl: './antes-de-empezar.css',
})
export class AntesDeEmpezar implements OnInit {
  readonly config = CONFIG_DOCUMENTOS;

  acepto = false;
  guardando = signal(false);
  error = signal('');
  sesion = signal<Sesion | null>(null);

  constructor(private router: Router) {}

  async ngOnInit() {
    const sesion = await obtenerSesion();
    if (!sesion) {
      await supabase.auth.signOut();
      this.router.navigate(['/login'], { queryParams: { motivo: 'sesion_vencida' } });
      return;
    }

    this.sesion.set(sesion);

    const yaAcepto = await tieneAceptacionVigente(sesion.idUsuario);
    if (yaAcepto) {
      this.router.navigateByUrl('/menu');
    }
  }

  async continuar() {
    this.error.set('');
    const sesion = this.sesion();
    if (!sesion || !this.acepto) return;

    this.guardando.set(true);
    const { error } = await supabase.from('aceptacion_documentos').insert({
      id_usuario: sesion.idUsuario,
      version_terminos: this.config.versionTerminos,
      version_privacidad: this.config.versionPrivacidad,
      fecha_aceptacion: new Date().toISOString(),
    });
    this.guardando.set(false);

    if (error) {
      this.error.set('No pude registrar tu aceptación. Intenta nuevamente.');
      return;
    }

    this.router.navigateByUrl('/menu');
  }

  async salir() {
    await supabase.auth.signOut();
    this.router.navigateByUrl('/login');
  }
}
