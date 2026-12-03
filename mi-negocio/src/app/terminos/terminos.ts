import { Component } from '@angular/core';
import { RouterLink } from '@angular/router';
import { CONFIG_DOCUMENTOS } from '../config-documentos';

@Component({
  selector: 'app-terminos',
  imports: [RouterLink],
  templateUrl: './terminos.html',
  styleUrl: './terminos.css',
})
export class Terminos {
  readonly config = CONFIG_DOCUMENTOS;
}
