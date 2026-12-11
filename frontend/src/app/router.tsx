import { Component, lazy, Suspense, type ReactNode } from 'react'
import {
  BrowserRouter,
  Navigate,
  Outlet,
  Route,
  Routes,
} from 'react-router-dom'
import { useSession } from '../features/auth/session-context'
import { AboutPage } from '../pages/catalog/AboutPage'
import { CatalogPage } from '../pages/catalog/CatalogPage'
import { ProducerDetailPage } from '../pages/catalog/ProducerDetailPage'
import { ProductDetailPage } from '../pages/catalog/ProductDetailPage'
import { ProducersPage } from '../pages/catalog/ProducersPage'
import { Button } from '../shared/components/Button'
import { Feedback } from '../shared/components/Feedback'
import { CatalogLayout } from './CatalogLayout'

const MyProfilePage = lazy(() =>
  import('../pages/account/MyProfilePage').then((module) => ({
    default: module.MyProfilePage,
  })),
)
const AccountLoginPage = lazy(() =>
  import('../pages/account/MyProductsPage').then((module) => ({
    default: module.AccountLoginPage,
  })),
)
const PasswordRecoveryPage = lazy(() =>
  import('../pages/account/PasswordRecoveryPage').then((module) => ({
    default: module.PasswordRecoveryPage,
  })),
)
const BackofficeLayout = lazy(() =>
  import('./BackofficeLayout').then((module) => ({
    default: module.BackofficeLayout,
  })),
)
const ProducersReviewPage = lazy(() =>
  import('../pages/backoffice/ProducersReviewPage').then((module) => ({
    default: module.ProducersReviewPage,
  })),
)
const ProductsReviewPage = lazy(() =>
  import('../pages/backoffice/ProductsReviewPage').then((module) => ({
    default: module.ProductsReviewPage,
  })),
)
const UserLinksPage = lazy(() =>
  import('../pages/backoffice/UserLinksPage').then((module) => ({
    default: module.UserLinksPage,
  })),
)
const DestaquesPage = lazy(() =>
  import('../pages/backoffice/DestaquesPage').then((module) => ({
    default: module.DestaquesPage,
  })),
)
const BannersPage = lazy(() =>
  import('../pages/backoffice/BannersPage').then((module) => ({
    default: module.BannersPage,
  })),
)

function LoadingFeedback() {
  return (
    <div className="mx-auto max-w-7xl px-4 py-14 sm:px-6 lg:px-8">
      <Feedback title="Carregando..." />
    </div>
  )
}

class LazyLoadBoundary extends Component<
  { children: ReactNode },
  { failed: boolean }
> {
  state = { failed: false }

  static getDerivedStateFromError() {
    return { failed: true }
  }

  render() {
    if (!this.state.failed) {
      return this.props.children
    }

    return (
      <div className="mx-auto max-w-7xl px-4 py-14 sm:px-6 lg:px-8">
        <Feedback title="Não foi possível carregar esta página." tone="error" />
        <div className="mt-4 flex justify-center">
          <Button onClick={() => window.location.reload()}>Recarregar</Button>
        </div>
      </div>
    )
  }
}

function LazyPage({ children }: { children: ReactNode }) {
  return (
    <LazyLoadBoundary>
      <Suspense fallback={<LoadingFeedback />}>{children}</Suspense>
    </LazyLoadBoundary>
  )
}

function BackofficeShell() {
  return (
    <LazyLoadBoundary>
      <Suspense
        fallback={
          <div className="min-h-screen bg-backoffice">
            <LoadingFeedback />
          </div>
        }
      >
        <BackofficeLayout />
      </Suspense>
    </LazyLoadBoundary>
  )
}

function ProtectedRoute() {
  const { authenticated, isAdmin } = useSession()
  if (!authenticated) return <Navigate to="/minha-conta/login" replace />
  if (!isAdmin) return <Navigate to="/minha-conta/perfil" replace />

  return <Outlet />
}

export function AppRouter() {
  return (
    <BrowserRouter>
      <Routes>
        <Route element={<CatalogLayout />}>
          <Route index element={<CatalogPage />} />
          <Route path="quem-somos" element={<AboutPage />} />
          <Route path="produtores" element={<ProducersPage />} />
          <Route path="produtores/:id" element={<ProducerDetailPage />} />
          <Route path="produtos/:id" element={<ProductDetailPage />} />
          <Route
            path="minha-conta/login"
            element={
              <LazyPage>
                <AccountLoginPage />
              </LazyPage>
            }
          />
          <Route
            path="minha-conta/recuperar-senha"
            element={
              <LazyPage>
                <PasswordRecoveryPage />
              </LazyPage>
            }
          />
          <Route
            path="minha-conta/perfil"
            element={
              <LazyPage>
                <MyProfilePage />
              </LazyPage>
            }
          />
          <Route
            path="minha-conta/produtos"
            element={<Navigate to="/minha-conta/perfil" replace />}
          />
          <Route path="inscricao" element={<Navigate to="/minha-conta/login?modo=cadastro" replace />} />
        </Route>

        <Route path="/backoffice/login" element={<Navigate to="/minha-conta/login" replace />} />

        <Route element={<ProtectedRoute />}>
          <Route element={<BackofficeShell />}>
            <Route
              path="/backoffice"
              element={<Navigate to="/backoffice/produtores" replace />}
            />
            <Route
              path="/backoffice/produtores"
              element={
                <LazyPage>
                  <ProducersReviewPage />
                </LazyPage>
              }
            />
            <Route
              path="/backoffice/produtos"
              element={
                <LazyPage>
                  <ProductsReviewPage />
                </LazyPage>
              }
            />
            <Route
              path="/backoffice/usuarios"
              element={
                <LazyPage>
                  <UserLinksPage />
                </LazyPage>
              }
            />
            <Route
              path="/backoffice/destaques"
              element={
                <LazyPage>
                  <DestaquesPage />
                </LazyPage>
              }
            />
            <Route
              path="/backoffice/banners"
              element={
                <LazyPage>
                  <BannersPage />
                </LazyPage>
              }
            />
          </Route>
        </Route>

        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </BrowserRouter>
  )
}
