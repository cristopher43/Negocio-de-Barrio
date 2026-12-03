import { Component } from '@angular/core';
import { Location } from '@angular/common';
import { Router } from '@angular/router';
import { CONFIG_DOCUMENTOS } from '../config-documentos';
import { supabase } from '../supabase';

@Component({
  selector: 'app-privacidad',
  imports: [],
  templateUrl: './privacidad.html',
  styleUrl: './privacidad.css',
})
export class Privacidad {
  readonly config = CONFIG_DOCUMENTOS;

  constructor(
    private location: Location,
    private router: Router
  ) {}

  async volver() {
    if (window.history.length > 1) {
      this.location.back();
      return;
    }
    const { data } = await supabase.auth.getSession();
    this.router.navigateByUrl(data.session ? '/menu' : '/login');
  }
}
