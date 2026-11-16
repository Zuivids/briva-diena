import { Routes } from '@angular/router';
import { AuthGuard } from './shared/services/auth.guard';

export const routes: Routes = [
  {
    path: '',
    loadComponent: () => import('./pages/landing/landing.component').then(m => m.LandingComponent)
  },
  {
    path: 'trips',
    loadComponent: () => import('./pages/trips/trips.component').then(m => m.TripsComponent)
  },
  {
    path: 'trip/:id',
    loadComponent: () => import('./pages/trip-detail/trip-detail.component').then(m => m.TripDetailComponent)
  },
  {
    path: 'about',
    loadComponent: () => import('./pages/about/about.component').then(m => m.AboutComponent)
  },
  {
    path: 'contacts',
    loadComponent: () => import('./pages/contacts/contacts.component').then(m => m.ContactsComponent)
  },
  {
    path: 'reviews',
    loadComponent: () => import('./pages/reviews/reviews.component').then(m => m.ReviewsComponent)
  },
  {
    path: 'reviews-test',
    loadComponent: () => import('./pages/reviews-test/reviews-test.component').then(m => m.ReviewsTestComponent)
  },
  {
    path: 'faq',
    loadComponent: () => import('./pages/faq/faq.component').then(m => m.FAQComponent)
  },
  {
    path: 'jaunumi-par-celojumiem',
    loadComponent: () => import('./pages/jaunumi-par-celojumiem/jaunumi-par-celojumiem.component').then(m => m.JaunumiParCelojumiemComponent)
  },
  {
    path: 'registration',
    loadComponent: () => import('./pages/registration/registration.component').then(m => m.RegistrationComponent)
  },
  {
    path: 'registration/:tripId',
    loadComponent: () => import('./pages/registration/registration.component').then(m => m.RegistrationComponent)
  },
  {
    path: 'policies/privacy-policy',
    loadComponent: () => import('./pages/policies/privacy-policy/privacy-policy.component').then(m => m.PrivacyPolicyComponent)
  },
  {
    path: 'policies/pirmsliguma-informacija',
    loadComponent: () => import('./pages/policies/pirmsliguma-informacija/pirmsliguma-informacija.component').then(m => m.PirmsligumainformacijaComponent)
  },
  {
    path: 'policies/standarta-informacijas-veidlapa',
    loadComponent: () => import('./pages/policies/standarta-informacijas-veidlapa/standarta-informacijas-veidlapa.component').then(m => m.StandartatInformacijasVeidlapaComponent)
  },
  {
    path: 'admin/login',
    loadComponent: () => import('./admin/login/admin-login.component').then(m => m.AdminLoginComponent)
  },
  {
    path: 'admin/dashboard',
    loadComponent: () => import('./admin/dashboard/admin-dashboard.component').then(m => m.AdminDashboardComponent),
    canActivate: [AuthGuard]
  },
  {
    path: 'admin/registrations',
    loadComponent: () => import('./admin/registrations/admin-registrations.component').then(m => m.AdminRegistrationsComponent),
    canActivate: [AuthGuard]
  },
  {
    path: 'admin/trips',
    loadComponent: () => import('./admin/trip-management/trip-management.component').then(m => m.TripManagementComponent),
    canActivate: [AuthGuard]
  },
  {
    path: 'admin/jaunumi',
    loadComponent: () => import('./admin/newsletter-signups/newsletter-signups.component').then(m => m.AdminNewsletterSignupsComponent),
    canActivate: [AuthGuard]
  },
  {
    path: 'admin/atsauksmes',
    loadComponent: () => import('./admin/reviews-settings/reviews-settings.component').then(m => m.AdminReviewsSettingsComponent),
    canActivate: [AuthGuard]
  },
  // Canonical SEO-friendly trip URL (title-slug + start date, no id) — must stay
  // last so it doesn't shadow any of the fixed single-segment paths above.
  {
    path: ':slug',
    loadComponent: () => import('./pages/trip-detail/trip-detail.component').then(m => m.TripDetailComponent)
  }
];

