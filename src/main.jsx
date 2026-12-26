import React, { useState } from 'react'
import { createRoot } from 'react-dom/client'
import App from './App.jsx'
import Preloader from './components/Preloader.jsx'
import './styles.css'

function Root() {
  const [loading, setLoading] = useState(true)
  return <>{loading && <Preloader onDone={() => setLoading(false)}/>}<App/></>
}
createRoot(document.getElementById('root')).render(<React.StrictMode><Root/></React.StrictMode>)
