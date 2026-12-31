const months = "JANUARI FEBRUARI MARET APRIL MEI JUNI JULI AGUSTUS SEPTEMBER OKTOBER NOVEMBER DESEMBER".split(" ");
const pad = n => String(n).padStart(2,"0");

export function tabs(html) {
  const names = [...html.matchAll(/docs-sheet-tab-caption">([^<]+)</g)].map(m => m[1].trim());
  return [...new Set(names.filter(n => /\b\d{1,2}\s*\/\s*\d{1,2}\b/.test(n)))];
}

// Google Visualization's quoted CSV may include newlines or quotes within a field.
export function readRows(text) {
  const rows = [];
  let row = [], value = "", quoted = false;
  for (let i=0; i<text.length; i++) {
    const c = text[i];
    if (c === '"') {
      if (quoted && text[i+1] === '"') { value += '"'; i++; }
      else quoted = !quoted;
    } else if (!quoted && (c === "," || c === "\n")) {
      row.push(value.trim()); value = "";
      if (c === "\n") { rows.push(row); row = []; }
    } else value += c;
  }
  if (quoted) throw Error("csv");
  if (row.length || value) rows.push([...row,value.trim()]);
  return rows;
}

export function parseSheet(name, csv) {
  const rows = readRows(csv);
  const heading = rows[0]?.[0]?.toUpperCase().match(/(\d{1,2})\s+([A-Z]+)\s+(\d{4})$/);
  const tab = name.match(/(\d{1,2})\s*\/\s*(\d{1,2})/);
  if (!heading || !tab) throw Error("header");
  const month = months.indexOf(heading[2])+1;
  if (!month || +tab[1] !== +heading[1] || +tab[2] !== month) throw Error("wrong_date");
  const date = heading[3]+"-"+pad(month)+"-"+pad(+heading[1]);
  if (new Date(date).toISOString().slice(0,10) !== date) throw Error("date");
  const slots = [];
  let block = 0;
  for (const [i,row] of rows.entries()) {
    const starts = row.flatMap((cell,j) => /^jam mulai$/i.test(cell) ? [j] : []);
    if (!starts.length) continue;
    if (block>1 || starts.length !== block+3) throw Error("layout");
    for (const [j,col] of starts.entries()) {
      const room = (block===0 ? 7 : 10)+j;
      if (!/^nama$/i.test(row[col+4]) || !/^jam selesai$/i.test(row[col+2])) throw Error("columns");
      for (let h=9;h<=25;h++) {
        const line=rows[i+h-8];
        const time=line?.[col]?.match(/^(\d{1,2}):00$/);
        if (!time || +time[1]%24 !== h%24 || line.length<=col+4) throw Error("time");
        const status=line[col+3], customer=line[col+4];
        if ((status || customer) && !/\b(?:cancel(?:led|ed)?|batal|dibatalkan)\b/i.test(status+" "+customer)) {
          slots.push(room*100+h);
        }
      }
    }
    block++;
  }
  if (block!==2) throw Error("incomplete");
  return {date,slots};
}
