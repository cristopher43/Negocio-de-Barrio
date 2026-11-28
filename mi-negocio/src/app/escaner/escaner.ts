import { AfterViewInit, Component, ElementRef, EventEmitter, OnDestroy, Output, ViewChild, signal } from '@angular/core';
import { BrowserMultiFormatReader, IScannerControls } from '@zxing/browser';
import { BarcodeFormat, DecodeHintType } from '@zxing/library';

@Component({
  selector: 'app-escaner',
  templateUrl: './escaner.html',
  styleUrl: './escaner.css',
})
export class Escaner implements AfterViewInit, OnDestroy {
  @ViewChild('video') video!: ElementRef<HTMLVideoElement>;
  @Output() leido = new EventEmitter<string>();
  @Output() cerrado = new EventEmitter<void>();

  error = signal('');
  iniciando = signal(true);
  private lector: BrowserMultiFormatReader;
  private controles: IScannerControls | null = null;
  private lecturaProcesada = false;

  constructor() {
    // 1. Configuramos los formatos comerciales habituales (EAN-13, EAN-8, UPC, Code 128)
    // Al indicarle los formatos exactos, la lectura es mucho más rápida y precisa.
    const hints = new Map();
    const formatos = [
      BarcodeFormat.EAN_13,
      BarcodeFormat.EAN_8,
      BarcodeFormat.UPC_A,
      BarcodeFormat.UPC_E,
      BarcodeFormat.CODE_128,
      BarcodeFormat.CODE_39,
      BarcodeFormat.QR_CODE,
    ];

    hints.set(DecodeHintType.POSSIBLE_FORMATS, formatos);
    hints.set(DecodeHintType.TRY_HARDER, true);

    this.lector = new BrowserMultiFormatReader(hints);
  }

  // Cuando se muestra el componente, prende la cámara
  ngAfterViewInit() {
    void this.iniciar();
  }

  async iniciar() {
    this.detener();
    this.error.set('');
    this.iniciando.set(true);
    this.lecturaProcesada = false;

    if (!window.isSecureContext || !navigator.mediaDevices?.getUserMedia) {
      this.iniciando.set(false);
      this.error.set('El navegador bloquea la cámara en esta dirección. Abre la app con HTTPS y vuelve a intentar.');
      return;
    }

    try {
      // Preferimos la cámara trasera y dejamos que el teléfono ajuste la resolución disponible.
      const constraints: MediaStreamConstraints = {
        video: {
          facingMode: { ideal: 'environment' },
          width: { ideal: 1280 },
          height: { ideal: 720 },
        },
      };

      this.controles = await this.lector.decodeFromConstraints(
        constraints,
        this.video.nativeElement,
        (resultado) => {
          if (resultado && !this.lecturaProcesada) {
            this.lecturaProcesada = true;
            this.detener();
            this.leido.emit(resultado.getText());
          }
        }
      );
      this.iniciando.set(false);
    } catch (error) {
      this.iniciando.set(false);
      const nombre = (error as { name?: string } | null)?.name ?? '';

      if (nombre === 'NotAllowedError' || nombre === 'SecurityError') {
        this.error.set('No hay permiso para usar la cámara. Actívalo en los ajustes del navegador y vuelve a intentar.');
      } else if (nombre === 'NotFoundError' || nombre === 'DevicesNotFoundError') {
        this.error.set('No encontré una cámara disponible en este dispositivo.');
      } else if (nombre === 'NotReadableError' || nombre === 'TrackStartError') {
        this.error.set('La cámara está ocupada por otra aplicación. Ciérrala y vuelve a intentar.');
      } else {
        this.error.set('No pude iniciar la cámara. Comprueba el permiso y vuelve a intentar.');
      }
    }
  }

  cerrar() {
    this.detener();
    this.cerrado.emit();
  }

  // Si el componente desaparece, apaga la cámara
  ngOnDestroy() {
    this.detener();
  }

  private detener() {
    this.controles?.stop();
    this.controles = null;
  }
}
