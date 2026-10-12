/** 常用语言颜色（近似 GitHub 语言统计色） */
const LANGUAGE_COLORS: Record<string, string> = {
  JavaScript: '#f1e05a',
  TypeScript: '#3178c6',
  Python: '#3572A5',
  Go: '#00ADD8',
  Rust: '#dea584',
  Java: '#b07219',
  'C#': '#178600',
  'C++': '#f34b7d',
  C: '#555555',
  Vue: '#41b883',
  HTML: '#e34c26',
  CSS: '#563d7c',
  SCSS: '#c6538c',
  Shell: '#89e051',
  Kotlin: '#A97BFF',
  Swift: '#F05138',
  PHP: '#4F5D95',
  Ruby: '#701516',
  Dart: '#00B4AB',
  Lua: '#000080',
  Zig: '#ec915c',
  Haskell: '#5e5086',
  'Objective-C': '#438eff',
  'Jupyter Notebook': '#DA5B0B',
  Markdown: '#083fa1',
};

export function languageColor(name: string | null | undefined): string {
  if (!name) return '#9ca3af';
  return LANGUAGE_COLORS[name] ?? '#9ca3af';
}
