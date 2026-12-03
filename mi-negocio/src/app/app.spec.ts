import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { App } from './app';
import { formatoMiles, soloNumero } from './formato';
import { traducirErrorAuth } from './sesion';
import { CONFIG_DOCUMENTOS } from './config-documentos';

describe('App', () => {
  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [App],
      providers: [provideRouter([])],
    }).compileComponents();
  });

  it('should create the app', () => {
    const fixture = TestBed.createComponent(App);
    const app = fixture.componentInstance;
    expect(app).toBeTruthy();
  });

  it('should render router-outlet', () => {
    const fixture = TestBed.createComponent(App);
    fixture.detectChanges();
    const compiled = fixture.nativeElement as HTMLElement;
    expect(compiled.querySelector('router-outlet')).toBeTruthy();
  });
});

describe('Utilidades de formato', () => {
  it('formatea miles en formato chileno', () => {
    expect(formatoMiles(1500)).toBe('1.500');
    expect(formatoMiles('')).toBe('');
    expect(formatoMiles(null)).toBe('');
  });

  it('convierte texto formateado a número', () => {
    expect(soloNumero('1.500')).toBe(1500);
    expect(soloNumero('')).toBe(0);
    expect(soloNumero(null)).toBe(0);
  });
});

describe('Auth y documentos', () => {
  it('traduce errores comunes de Supabase Auth a español', () => {
    expect(traducirErrorAuth('Invalid login credentials')).toContain('Correo o clave incorrectos');
    expect(traducirErrorAuth('jwt expired')).toContain('sesión venció');
  });

  it('mantiene versiones configuradas para términos y privacidad', () => {
    expect(CONFIG_DOCUMENTOS.versionTerminos).toBeTruthy();
    expect(CONFIG_DOCUMENTOS.versionPrivacidad).toBeTruthy();
  });
});
