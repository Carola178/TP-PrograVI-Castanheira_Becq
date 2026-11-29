import { Component, signal } from '@angular/core';
import { Auth } from '../../services/auth';
import { RolServicio } from '../../services/rolServicio';
import { Router, RouterLink } from '@angular/router';
import {
  FormControl,
  FormGroup,
  ReactiveFormsModule,
  Validators
} from '@angular/forms';
import { passwordsIncorrectas } from '../validators/usuario.validators';

@Component({
  imports: [RouterLink, ReactiveFormsModule],
  selector: 'app-login',
  styleUrl: './login.css',
  templateUrl: './login.html',
})
export class Login {

  mostrarModalBienvenida = signal(false);
  errorMessage = signal<string | null>(null);
  iniciandoSesion = signal(false);

  // Mostrar u ocultar contraseña
  mostrarPassword = signal(false);

  accesoAdministrador: boolean = false;

  loginModel = new FormGroup({

    email: new FormControl("", {
      validators: [
        Validators.required,
        Validators.minLength(3),
        Validators.maxLength(25),
        Validators.email
      ]
    }),

    password: new FormControl("", {
      validators: [
        Validators.required,
        Validators.minLength(3),
        Validators.maxLength(12),
        passwordsIncorrectas()
      ]
    })

  });

  constructor(
    private auth: Auth,
    private router: Router,
    private rolServicio: RolServicio
  ) {}

  // Alternar visibilidad de la contraseña

  alternarPassword(): void {
    this.mostrarPassword.update(valor => !valor);
  }

  async onSubmit(
    event: Event,
    accesoAdmin: boolean = false
  ): Promise<void> {

    event.preventDefault();

    if (this.iniciandoSesion()) return;

    this.errorMessage.set(null);

    if (this.loginModel.invalid) {

      this.loginModel.markAllAsTouched();

      this.errorMessage.set(
        'Por favor, completa los campos correctamente.'
      );

      return;
    }

    this.iniciandoSesion.set(true);

    try {

      const credenciales = this.loginModel.value;

      const resultado = await this.auth.signIn(
        credenciales.email!,
        credenciales.password!
      );

      if (resultado.error) {

        this.errorMessage.set(
          'El correo electrónico o la contraseña ingresados no son correctos.'
        );

        return;
      }

      // Validar permisos administrativos

      if (accesoAdmin) {

        const esAdmin = await this.auth.esAdmin();

        const tienePermisos = esAdmin ||
          await this.rolServicio.tieneAccesoAdministrativo();

        if (!tienePermisos) {

          await this.auth.signOut();

          this.errorMessage.set(
            'No tenés permisos para acceder al panel de administración.'
          );

          return;
        }
      }

      // Guardar el tipo de acceso solicitado

      this.accesoAdministrador = accesoAdmin;

      // Mostrar modal de bienvenida

      this.mostrarModalBienvenida.set(true);

    } catch (error) {

      console.error('Error al iniciar sesión:', error);

      this.errorMessage.set(
        'Ocurrió un error al iniciar sesión.'
      );

    } finally {

      if (!this.mostrarModalBienvenida()) {
        this.iniciandoSesion.set(false);
      }

    }
  }

  // Continuar después del modal de bienvenida

  async continuarAlSistema(): Promise<void> {

    try {

      await this.router.navigate([
        this.accesoAdministrador
          ? '/admin'
          : '/cartelera'
      ]);

    } catch (error) {

      console.error('Error de navegación:', error);

      this.errorMessage.set(
        'No se pudo acceder al sistema.'
      );

    } finally {

      this.mostrarModalBienvenida.set(false);
      this.iniciandoSesion.set(false);

    }
  }

  onContinuarComoInvitado(): void {
    this.router.navigate(['/cartelera']);
  }
}