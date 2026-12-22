// The languages BugDrill knows, backend first, and how their files end.
export const LANGUAGE_NAMES = {
  python: 'Python',
  node: 'Node.js',
  java: 'Java',
  go: 'Go',
  php: 'PHP',
  ruby: 'Ruby',
  react: 'React',
  javascript: 'JavaScript',
  typescript: 'TypeScript',
  sql: 'SQL',
}

const ENDINGS = {
  py: 'python',
  java: 'java',
  go: 'go',
  php: 'php',
  rb: 'ruby',
  tsx: 'react', // works for .jsx code too
  jsx: 'react',
  js: 'javascript',
  ts: 'typescript',
  sql: 'sql',
}

export const languageOf = (path) => ENDINGS[path.split('.').pop()]
// Node is JavaScript too, so its files also end in .js
export const endingOf = (language) =>
  language === 'node' ? 'js' : Object.keys(ENDINGS).find((ending) => ENDINGS[ending] === language)

// Look for words that only one language has. Empty means: not sure.
const SIGNS = [
  ['php', /<\?php/],
  ['java', /System\.out\.|^import java|public static void main/m],
  ['go', /^package \w+$|^func /m],
  ['ruby', /^\s*puts |^\s*end$/m],
  ['node', /\bexpress\(\)|(from |require\()['"](express|mongoose|mongodb)['"]/],
  ['react', /from ['"]react['"]|(^|return|\(|=>)\s*<\w*[ />]|className=/m],
  ['typescript', /^(?=[^]*\b(const|let|function)\b)[^]*(: (string|number|boolean)\b|^interface \w+)/m],
  ['javascript', /console\.log|=>|\b(const|let|var|function)\b/],
  ['python', /^\s*(def|class|for|if) .*:|\bprint\(/m],
]

export const guessLanguage = (code) => SIGNS.find(([, sign]) => sign.test(code))?.[0] ?? ''
