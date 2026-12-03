import { Component } from '@angular/core';
import { Location } from '@angular/common';
import { Router, RouterLink } from '@angular/router';
import { CONFIG_DOCUMENTOS } from '../config-documentos';
import { supabase } from '../supabase';

@Component({
  selector: 'app-terminos',
  imports: [RouterLink],
  templateUrl: './terminos.html',
  styleUrl: './terminos.css',
})
export class Terminos {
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
