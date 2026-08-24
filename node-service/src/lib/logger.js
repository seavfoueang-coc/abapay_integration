function write(level, details, message) {
  const record = { time: new Date().toISOString(), level, message };
  if (details && typeof details === 'object') Object.assign(record, details);
  console[level === 'error' ? 'error' : 'log'](JSON.stringify(record));
}

export const logger = {
  info: (details, message) => write('info', details, message),
  warn: (details, message) => write('warn', details, message),
  error: (details, message) => write('error', details, message),
};
