import { Component } from '@angular/core';
import { RouterLink } from '@angular/router';
import { CONFIG_DOCUMENTOS } from '../config-documentos';

@Component({
  selector: 'app-privacidad',
  imports: [RouterLink],
  templateUrl: './privacidad.html',
  styleUrl: './privacidad.css',
})
export class Privacidad {
  readonly config = CONFIG_DOCUMENTOS;
}
