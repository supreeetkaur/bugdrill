import { ArrowLeft } from 'lucide-react'
import { fromFolder, fromGitHub } from './projects'

export default function AddProject({ opening, error, onStart }) {
  function submitLink(event) {
    event.preventDefault()
    const link = new FormData(event.target).get('link')
    onStart('project', () => fromGitHub(link))
  }

  return (
    <div className="page narrow">
      <a className="back" href="#code">
        <ArrowLeft size={18} /> Back
      </a>
      <h1>A whole project</h1>
      <p className="soft">
        We break one line in a copy, and you find it. Your project needs tests that pass: pytest for Python and SQL,
        Vitest or Jest for JavaScript and TypeScript. For Java, Go, PHP and Ruby, paste one file instead. The code stays in this browser tab.
      </p>
      <fieldset disabled={opening !== ''}>
        <form onSubmit={submitLink}>
          <label htmlFor="link">Public GitHub link</label>
          <div className="row">
            <input id="link" name="link" placeholder="github.com/name/project" required />
            <button className="primary">Start</button>
          </div>
        </form>
        <label htmlFor="folder">Or a folder on this computer</label>
        <input
          id="folder"
          type="file"
          webkitdirectory=""
          onChange={(event) => {
            const { files } = event.target
            if (files.length) onStart('project', () => fromFolder(files))
          }}
        />
      </fieldset>
      <p role="status">{opening && 'Reading the project and running its tests. This can take a minute.'}</p>
      {error && (
        <pre className="error" role="alert">
          {error}
        </pre>
      )}
    </div>
  )
}
