import { AppRouter } from './app/router'
import { SessionProvider } from './features/auth/SessionProvider'

function App() {
  return <SessionProvider><AppRouter /></SessionProvider>
}

export default App
