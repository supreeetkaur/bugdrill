import { useState } from 'react'
import { api, setUser } from './api'

export default function Login({ onLogin }) {
  const [isNew, setIsNew] = useState(false)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  async function submit(event) {
    event.preventDefault()
    const form = new FormData(event.target)
    setBusy(true)
    setError('')
    try {
      const send = isNew ? api.register : api.login
      setUser(await send(form.get('username'), form.get('password')))
      onLogin()
    } catch (problem) {
      setError(problem.message)
      setBusy(false)
    }
  }

  return (
    <div className="page narrow">
      <form onSubmit={submit}>
        <h1>{isNew ? 'Create your account' : 'Log in'}</h1>
        <p className="soft">An account saves which problems you fixed, and shows which bugs you find hard.</p>
        <label htmlFor="username">Username</label>
        <input
          id="username"
          name="username"
          autoComplete="username"
          autoCapitalize="none"
          required
          minLength={isNew ? 3 : 1}
          maxLength={40}
        />
        <label htmlFor="password">Password</label>
        <input
          id="password"
          name="password"
          type="password"
          autoComplete={isNew ? 'new-password' : 'current-password'}
          required
          minLength={isNew ? 8 : 1}
          maxLength={200}
        />
        {isNew && <p className="soft">Use at least 8 characters. There is no email, so a lost password cannot be reset.</p>}
        {error && (
          <p className="error" role="alert">
            {error}
          </p>
        )}
        <button className="primary" disabled={busy}>
          {isNew ? 'Create account' : 'Log in'}
        </button>
        <button type="button" className="link" onClick={() => setIsNew(!isNew)}>
          {isNew ? 'I already have an account' : 'Create an account'}
        </button>
      </form>
    </div>
  )
}
