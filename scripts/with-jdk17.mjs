import { spawn } from 'node:child_process';
import { existsSync, readdirSync } from 'node:fs';
import { join } from 'node:path';

const DEFAULT_JDK = 'C:\\Program Files\\Eclipse Adoptium\\jdk-17.0.21.10002-hotspot';

function findJdk17() {
  const configured = process.env['FLIPFILE_JDK17'];
  if (configured && existsSync(join(configured, 'bin', 'java.exe'))) {
    return configured;
  }
  if (existsSync(join(DEFAULT_JDK, 'bin', 'java.exe'))) {
    return DEFAULT_JDK;
  }

  const adoptium = 'C:\\Program Files\\Eclipse Adoptium';
  if (existsSync(adoptium)) {
    const candidates = readdirSync(adoptium).filter((name) => name.startsWith('jdk-17'));
    for (const name of candidates.sort().reverse()) {
      const candidate = join(adoptium, name);
      if (existsSync(join(candidate, 'bin', 'java.exe'))) {
        return candidate;
      }
    }
  }

  const programFiles = process.env['ProgramFiles'] ?? 'C:\\Program Files';
  const microsoft = join(programFiles, 'Microsoft');
  if (existsSync(microsoft)) {
    const candidates = readdirSync(microsoft).filter((name) => name.startsWith('jdk-17'));
    for (const name of candidates.sort().reverse()) {
      const candidate = join(microsoft, name);
      if (existsSync(join(candidate, 'bin', 'java.exe'))) {
        return candidate;
      }
    }
  }

  return null;
}

const jdk = findJdk17();
if (!jdk) {
  console.error(
    'JDK 17 tidak ditemukan. Pasang Temurin 17 atau set FLIPFILE_JDK17 ke folder JDK 17.',
  );
  process.exit(1);
}

const separator = process.platform === 'win32' ? ';' : ':';
const env = {
  ...process.env,
  JAVA_HOME: jdk,
  PATH: `${join(jdk, 'bin')}${separator}${process.env['PATH'] ?? ''}`,
};

const separatorIndex = process.argv.indexOf('--');
const command = separatorIndex === -1 ? [] : process.argv.slice(separatorIndex + 1);

if (command.length === 0) {
  console.log(`JAVA_HOME=${jdk}`);
  const probe = spawn(join(jdk, 'bin', 'java.exe'), ['-version'], { env, stdio: 'inherit' });
  probe.on('exit', (code) => process.exit(code ?? 1));
} else {
  const [file, ...args] = command;
  const child = spawn(file, args, { env, stdio: 'inherit', shell: process.platform === 'win32' });
  child.on('exit', (code) => process.exit(code ?? 1));
  child.on('error', (error) => {
    console.error(`Gagal menjalankan ${file}: ${error.message}`);
    process.exit(1);
  });
}
