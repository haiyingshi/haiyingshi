import { readFileSync, writeFileSync } from 'node:fs'

const FEED_URL = process.env.FEED_URL || 'https://haiyingshi.github.io/rss.xml'
const MAX_POSTS = Number(process.env.MAX_POSTS || 5)
const README_PATH = 'README.md'
const START_MARKER = '<!-- BLOG-POST-LIST:START -->'
const END_MARKER = '<!-- BLOG-POST-LIST:END -->'

function extractTag(block, tag) {
  const cdataRe = new RegExp(`<${tag}><!\\[CDATA\\[([\\s\\S]*?)\\]\\]></${tag}>`)
  const cdataMatch = block.match(cdataRe)
  if (cdataMatch) return cdataMatch[1].trim()

  const plainRe = new RegExp(`<${tag}>([\\s\\S]*?)</${tag}>`)
  const plainMatch = block.match(plainRe)
  return plainMatch ? plainMatch[1].trim() : ''
}

function formatDate(raw) {
  if (!raw) return ''
  const d = new Date(raw)
  if (Number.isNaN(d.getTime())) return ''
  const y = d.getFullYear()
  const m = String(d.getMonth() + 1).padStart(2, '0')
  const day = String(d.getDate()).padStart(2, '0')
  return `${y}-${m}-${day}`
}

function escapeCell(text) {
  return text.replace(/\|/g, '\\|')
}

async function main() {
  const res = await fetch(FEED_URL)
  if (!res.ok) {
    throw new Error(`Failed to fetch RSS (${res.status}): ${FEED_URL}`)
  }

  const xml = await res.text()
  const rows = [...xml.matchAll(/<item>([\s\S]*?)<\/item>/g)]
    .slice(0, MAX_POSTS)
    .map((m) => {
      const block = m[1]
      const title = escapeCell(extractTag(block, 'title'))
      const link = extractTag(block, 'link')
      const date = formatDate(extractTag(block, 'pubDate')) || '-'
      return `| \`${date}\` | [**${title}**](${link}) |`
    })

  if (rows.length === 0) {
    console.log('RSS 中暂未找到文章条目，跳过更新。')
    return
  }

  const tableBlock = [
    '| 📅 发布日期 | ✍️ 文章标题 |',
    '| :---: | :--- |',
    ...rows
  ].join('\n')

  const readme = readFileSync(README_PATH, 'utf-8')
  const startIdx = readme.indexOf(START_MARKER)
  const endIdx = readme.indexOf(END_MARKER)
  if (startIdx === -1 || endIdx === -1 || endIdx < startIdx) {
    throw new Error('README.md 中未找到 BLOG-POST-LIST 标记区块')
  }

  const updated =
    readme.slice(0, startIdx + START_MARKER.length) +
    '\n' +
    tableBlock +
    '\n' +
    readme.slice(endIdx)

  if (updated === readme) {
    console.log('最新文章列表无变化。')
    return
  }

  writeFileSync(README_PATH, updated, 'utf-8')
  console.log(`已同步 ${rows.length} 篇文章到 README.md`)
}

main().catch((err) => {
  console.error(err)
  process.exit(1)
})
