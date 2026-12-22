// Where code comes from: pasted, the samples, a public GitHub link, or a folder on this computer.

import { endingOf } from './names'

const MAX_FILES = 60
const MAX_SIZE = 300_000

const sampleFiles = import.meta.glob('../../samples/*/*.{py,java,go,php,rb,js,jsx,ts,sql,json}', {
  query: '?raw',
  import: 'default',
  eager: true,
})

function sample(folder, language, level, name, about) {
  const files = {}
  for (const [path, text] of Object.entries(sampleFiles)) {
    const [file, parent] = path.split('/').reverse()
    if (parent === folder) files[file] = text
  }
  // Every complaint is one problem to solve.
  const complaints = Object.entries(JSON.parse(files['complaints.json']))
  const problems = complaints.map(([test, texts]) => ({ id: `${folder}/${test}`, test, ...texts }))
  return { language, level, name, about, files, problems }
}

export const samples = [
  sample(
    'cafe_bill',
    'python',
    'Easy',
    'Cafe bill',
    'This code makes the bill for a cafe. It adds up what you ordered, takes 10% off for members who spend 500 or more, and adds the delivery fee.',
  ),
  sample(
    'library',
    'python',
    'Medium',
    'Library',
    'This code runs a library. A member can borrow a few books for 14 days. A late book costs 5 a day, and never more than 200.',
  ),
  sample(
    'seats',
    'python',
    'Hard',
    'Cinema seats',
    'This code sells seats in a small cinema. There are five rows, A to E, with eight seats in each. It sells seats, cancels them, and finds free seats next to each other.',
  ),
  sample(
    'order_api',
    'node',
    'Medium',
    'Orders of a shop',
    'This code is the server of an online shop, made with Express and MongoDB. You can ask for the orders, add one, and cancel one that is not sent yet. At the end, it sends itself seven requests.',
  ),
  sample(
    'bank',
    'java',
    'Medium',
    'Small bank',
    'This code runs a small bank. You can put money in, take it out and send it to somebody. An account can go 500 below zero, and that costs a fee of 25.',
  ),
  sample(
    'rate_limit',
    'go',
    'Medium',
    'Too many requests',
    'This code protects an API. A free user may send 3 requests in 60 seconds, and a pro user 5. After that they have to wait.',
  ),
  sample(
    'web_shop',
    'php',
    'Easy',
    'Online shop',
    'This code works out what an order costs. SAVE10 takes 10% off from 1000. Shipping is 60, and it is free for members and above 1500.',
  ),
  sample(
    'car_park',
    'ruby',
    'Easy',
    'Car park',
    'This code works out what you pay in a car park. 30 minutes are free, then it is 40 for each hour you started, and never more than 200.',
  ),
  sample(
    'todo_list',
    'react',
    'Easy',
    'To-do list',
    'This code is a to-do list, made with React. We type in the box, tick the boxes and press the buttons, and write down what the page shows each time.',
  ),
  sample(
    'cart',
    'javascript',
    'Easy',
    'Shopping cart',
    'This code is the cart of an online shop. It adds up the items, takes off a coupon, and adds shipping. Shipping is free from 999.',
  ),
  sample(
    'bookings',
    'typescript',
    'Medium',
    'Meeting rooms',
    'This code books meeting rooms by the hour. The office is open from 8 to 20. A booking can be four hours at most, and a room can only have one booking at a time.',
  ),
  sample(
    'shop_reports',
    'sql',
    'Medium',
    'Shop reports',
    'These are questions to the database of a shop, written in SQL. Each file makes one report, for example the sales of December.',
  ),
]

export const languageOfProject = (name) => samples.find((project) => project.name === name)?.language
export const samplesIn = (language) => samples.filter((project) => project.language === language)
export const problemsIn = (language) => samplesIn(language).flatMap((project) => project.problems)

export function isTest(path) {
  const folders = path.split('/')
  const name = folders.pop()
  if (folders.some((folder) => ['test', 'tests', 'testing', '__tests__'].includes(folder))) return true
  if (/\.(test|spec)\./.test(name)) return true
  return name.startsWith('test_') || name.endsWith('_test.py') || name === 'conftest.py'
}

function isWanted(path) {
  const skip = /(^|\/)(\.[^/]+|node_modules|venv|env|__pycache__|build|dist)\//
  return /\.(py|js|ts|sql|json|txt|csv)$/.test(path) && !skip.test(path)
}

function checkSize(sizes) {
  const total = sizes.reduce((sum, size) => sum + size, 0)
  if (sizes.length > MAX_FILES || total > MAX_SIZE) {
    throw new Error(`This project is too big. The limit is ${MAX_FILES} files and ${MAX_SIZE / 1000} KB.`)
  }
}

function checkFiles(files) {
  const paths = Object.keys(files).filter((path) => /\.(py|js|ts|sql)$/.test(path))
  if (paths.every(isTest)) throw new Error('There is no Python, JavaScript, TypeScript or SQL code in this project.')
  if (!paths.some(isTest)) {
    throw new Error('This project has no tests. Paste one file on the first page instead.')
  }
  return files
}

// One piece of code that somebody pasted.
export function fromText(code, language) {
  return { name: 'Your code', pasted: true, files: { [`code.${endingOf(language)}`]: code } }
}

export async function fromGitHub(link) {
  const match = link.trim().match(/github\.com\/([\w.-]+)\/([\w.-]+)/)
  if (!match) throw new Error('That is not a GitHub project link. Example: github.com/name/project')
  const repo = `${match[1]}/${match[2].replace(/\.git$/, '')}`

  const reply = await fetch(`https://api.github.com/repos/${repo}/git/trees/HEAD?recursive=1`)
  if (reply.status === 404) throw new Error('I could not find that project. It has to be public.')
  if (!reply.ok) throw new Error('GitHub is refusing requests right now. Try again later, or use a folder.')

  const { tree } = await reply.json()
  const chosen = tree.filter((item) => item.type === 'blob' && isWanted(item.path))
  checkSize(chosen.map((item) => item.size))

  const files = {}
  await Promise.all(
    chosen.map(async ({ path }) => {
      const file = await fetch(`https://raw.githubusercontent.com/${repo}/HEAD/${encodeURI(path)}`)
      if (!file.ok) throw new Error(`I could not download ${path}.`)
      files[path] = await file.text()
    }),
  )
  return { name: repo, files: checkFiles(files) }
}

export async function fromFolder(list) {
  const chosen = [...list].filter((file) => isWanted(file.webkitRelativePath))
  checkSize(chosen.map((file) => file.size))

  const files = {}
  for (const file of chosen) {
    // The path starts with the name of the folder itself. Take that off.
    const path = file.webkitRelativePath.split('/').slice(1).join('/')
    files[path] = await file.text()
  }
  return { name: list[0].webkitRelativePath.split('/')[0], files: checkFiles(files) }
}
