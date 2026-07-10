const fs = require('fs');
const path = require('path');

function copyRecursiveSync(src, dest) {
  const exists = fs.existsSync(src);
  const stats = exists && fs.statSync(src);
  const isDirectory = exists && stats.isDirectory();
  if (isDirectory) {
    if (!fs.existsSync(dest)) {
      fs.mkdirSync(dest, { recursive: true });
    }
    fs.readdirSync(src).forEach((childItemName) => {
      copyRecursiveSync(path.join(src, childItemName), path.join(dest, childItemName));
    });
  } else {
    fs.copyFileSync(src, dest);
  }
}

// Clean and recreate dist
if (fs.existsSync('dist')) {
  fs.rmSync('dist', { recursive: true, force: true });
}
fs.mkdirSync('dist', { recursive: true });

// Files to copy
const filesToCopy = [
  'index.html',
  'prices.html',
  'import-export.html',
  'todo.html',
  'intelligence.html',
  'calculations.html'
];

filesToCopy.forEach(file => {
  if (fs.existsSync(file)) {
    fs.copyFileSync(file, path.join('dist', file));
    console.log(`Copied ${file} to dist/`);
  }
});

// Directories to copy
const dirsToCopy = ['css', 'js', 'assets'];
dirsToCopy.forEach(dir => {
  if (fs.existsSync(dir)) {
    copyRecursiveSync(dir, path.join('dist', dir));
    console.log(`Copied directory ${dir} to dist/`);
  }
});

console.log('Build complete! All static files are in dist/');
