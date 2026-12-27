import { test } from 'node:test'; import assert from 'node:assert/strict';
import { amountOf, cells, dateOf, orderOf, payeeOf, readStatement } from '../src/views/statement.ts';
const o = { currency: 'GBP', today: '2026-12-21' }, read = (t: string, x = o) => readStatement(t, x);
const short = (t: string, x = o) => read(t, x).rows.map((r) => `${r.date} ${r.amount} ${r.payee}`);

test('money is read exactly, however it’s written', () => {
  for (const [s, n] of [['£1,234.56', 123456], ['-£12.00', -1200], ['£-12', -1200], ['(12.34)', -1234], ['12.34-', -1234], ['1.234,56', 123456], ['1 234,56', 123456], ['+5.00', 500], ['12.34 DR', -1234], ['12.34CR', 1234], ['Â£9.99', 999], ['\ufffd9.99', 999], ['.5', 50], ['1,234', 123400], ['1,234,567', 123456700], ['12,5', 1250], ['-0.00', 0], ['−3.20', -320], ['12.34 GBP', 1234], ['12.34 USD', 1234], ['-12.34 CAD', -1234], ['12.34 AUD', 1234], ['12.34 NZD', 1234], ['12.34 HKD', 1234], ['USD 12.34', 1234], ['12.34 USD DR', -1234], ['12.34 GBP CR', 1234], ['(12.34)C', -1234], ['0.29', 29], ['1.005', 101], ['1’234.50', 123450]] as const) assert.equal(amountOf(s), n, s);
  for (const s of ['', 'abc', '=1+1', '12.34.56', '1e5', '--1', '12/34', 'NaN', '99999999999999999999']) assert.equal(amountOf(s), null, s);
  assert.equal(amountOf('1,500', 0), 1500); assert.equal(amountOf('1.234', 2, true), 123400); assert.equal(amountOf('1.500', 3), 1500);
});
test('dates in every shape a bank uses', () => {
  for (const s of ['21/12/2026', '21-12-2026', '21.12.26', '2026-12-21', '2026-12-21 09:15:00', '2026-12-21T09:15:00Z', '20261221', '21 Dec 2026', '21-Dec-26', '21 December 2026', 'Mon, 21 Dec 2026', '21st December 2026', 'December 21, 2026', "21/12'26", '21/12/2026 09:15']) assert.equal(dateOf(s), '2026-12-21', s);
  assert.equal(dateOf('12/21/2026', 'mdy'), '2026-12-21'); for (const s of ['', '31/02/2026', '12345678', 'Total', '21/13/2026', '1234.56']) assert.equal(dateOf(s), null, s);
});
test('day first or month first is settled by the file, never row by row', () => {
  assert.equal(orderOf(['01/02/2026', '13/02/2026'], o.today), 'dmy'); assert.equal(orderOf(['01/02/2026', '02/13/2026'], o.today), 'mdy'); assert.equal(orderOf(['01/02/2026'], o.today), 'dmy');
  assert.equal(orderOf(['11/02/2026', '12/03/2026'], '2026-12-21'), 'dmy'); assert.equal(orderOf(['01/12/2026', '02/12/2026'], '2026-02-20'), 'mdy', 'day first would be December, which hasn’t happened');
  assert.throws(() => orderOf(['13/02/2026', '02/13/2026'], o.today), /two different ways/);
});
test('the payee is who it was, not what the bank wrapped round it', () => {
  for (const [s, p] of [['TESCO STORES 3214    \tON 20 DEC BCC', 'Tesco Stores 3214'], ["'1234 20DEC26 , TESCO STORES 3214 , LONDON GB", 'Tesco Stores 3214'], ['1234 20DEC26 CD , WAITROSE , READING GB', 'Waitrose'], ['DIRECT DEBIT PAYMENT TO THAMES WATER REF 0012, MANDATE NO 0001', 'Thames Water'], ['CARD PAYMENT TO GREGGS ON 20-12-2026', 'Greggs'], ['PRET A MANGER )))', 'Pret A Manger'], ['Maya Okafor', 'Maya Okafor'], ['HMRC', 'HMRC'], ['=HYPERLINK("https://bad.example")', '=HYPERLINK("https://bad.example")'], ['', '']] as const) assert.equal(payeeOf(s), p);
  assert.equal(payeeOf('a\u202eb\u0000c'), 'a b c');
});
test('csv cells: quotes, doubled quotes, commas and line breaks inside them', () => assert.deepEqual(cells('a,"b ""x"", c","d\ne"\r\n\r\n1,2,3', ','), [['a', 'b "x", c', 'd\ne'], ['1', '2', '3']]));

const banks: Record<string, [string, string[]]> = {
  Barclays: ['Number,Date,Account,Amount,Subcategory,Memo\n ,20/12/2026,20-00-00 12345678,-12.50,PAYMENT,"TESCO STORES 3214    \tON 19 DEC BCC"\n ,18/12/2026,20-00-00 12345678,2100.00,DIRECTDEP,ALDER DENTAL     \tSALARY BGC', ['2026-12-20 -1250 Tesco Stores 3214', '2026-12-18 210000 Alder Dental']],
  HSBC: ['20/12/2026,"TESCO STORES 3214 )))",-12.50\n18/12/2026,ALDER DENTAL,"2,100.00"', ['2026-12-20 -1250 Tesco Stores 3214', '2026-12-18 210000 Alder Dental']],
  'First Direct': ['Date,Description,Amount,Balance\n20/12/2026,TESCO,-12.50,100.00\n18/12/2026,ALDER,"2,100.00",112.50', ['2026-12-20 -1250 Tesco', '2026-12-18 210000 Alder']],
  'Lloyds, Halifax': ["Transaction Date,Transaction Type,Sort Code,Account Number,Transaction Description,Debit Amount,Credit Amount,Balance\n20/12/2026,DEB,'30-00-00,12345678,TESCO STORES 3214,12.50,,887.50\n18/12/2026,BGC,'30-00-00,12345678,ALDER DENTAL,,2100.00,900.00", ['2026-12-20 -1250 Tesco Stores 3214', '2026-12-18 210000 Alder Dental']],
  'NatWest, RBS': ["\nDate, Type, Description, Value, Balance, Account Name, Account Number\n\n20/12/2026,POS,\"'1234 19DEC26 , TESCO STORES 3214 , LONDON GB\",-12.50,887.50,\"'MS A LARK\",\"'600000-12345678\"\n18/12/2026,BAC,\"'ALDER DENTAL\",2100.00,900.00,\"'MS A LARK\",\"'600000-12345678\"", ['2026-12-20 -1250 Tesco Stores 3214', '2026-12-18 210000 Alder Dental']],
  Nationwide: ['"Account Name:","FlexAccount ****12345"\r\n"Account Balance:","\ufffd887.50"\r\n"Available Balance: ","\ufffd887.50"\r\n\r\n"Date","Transaction type","Description","Paid out","Paid in","Balance"\r\n"18 Dec 2026","Bank credit","ALDER DENTAL","","\ufffd2,100.00","\ufffd900.00"\r\n"20 Dec 2026","Contactless Payment","TESCO STORES 3214","\ufffd12.50","","\ufffd887.50"', ['2026-12-18 210000 Alder Dental', '2026-12-20 -1250 Tesco Stores 3214']],
  Monzo: ['Transaction ID,Date,Time,Type,Name,Emoji,Category,Amount,Currency,Local amount,Local currency,Notes and #tags,Address,Receipt,Description,Category split,Money Out,Money In\ntx_1,20/12/2026,09:15:00,Card payment,Tesco,,Groceries,-12.50,GBP,-15.00,EUR,,,,TESCO STORES 3214,,-12.50,\ntx_2,18/12/2026,06:00:00,Faster payment,,,Income,2100.00,GBP,2100.00,GBP,,,,ALDER DENTAL,,,2100.00', ['2026-12-20 -1250 Tesco', '2026-12-18 210000 Alder Dental']],
  Starling: ['Date,Counter Party,Reference,Type,Amount (GBP),Balance (GBP),Spending Category,Notes\n18/12/2026,Alder Dental,SALARY,FASTER PAYMENT,2100.00,900.00,INCOME,\n20/12/2026,Tesco,TESCO 3214,CONTACTLESS,-12.50,887.50,GROCERIES,', ['2026-12-18 210000 Alder Dental', '2026-12-20 -1250 Tesco']],
  Revolut: ['Type,Product,Started Date,Completed Date,Description,Amount,Fee,Currency,State,Balance\nCARD_PAYMENT,Current,2026-12-19 10:00:00,2026-12-20 09:00:00,Tesco,-12.50,0.00,GBP,COMPLETED,887.50\nATM,Current,2026-12-19 10:00:00,2026-12-20 09:00:00,Cash at Example,-20.00,1.00,GBP,COMPLETED,866.50\nCARD_PAYMENT,Current,2026-12-19 10:00:00,,Refused Shop,-9.00,0.00,GBP,REVERTED,', ['2026-12-20 -1250 Tesco', '2026-12-20 -2100 Cash at Example']],
  'American Express': ['Date,Description,Card Member,Account #,Amount\n20/12/2026,TESCO STORES 3214,A LARK,-11001,12.50\n18/12/2026,PAYMENT RECEIVED - THANK YOU,A LARK,-11001,-100.00', ['2026-12-20 -1250 Tesco Stores 3214', '2026-12-18 10000 Payment Received - Thank You']],
  'American Express, short': ['Date,Description,Amount\n20/12/2026,TESCO,12.50\n18/12/2026,PAYMENT RECEIVED - THANK YOU,-100.00', ['2026-12-20 -1250 Tesco', '2026-12-18 10000 Payment Received - Thank You']],
  'Chase, with a direction': ['Date;Description;Debit/Credit;Amount\n20.12.2026;Tesco;Debit;12,50\n18.12.2026;Alder;Credit;2.100,00', ['2026-12-20 -1250 Tesco', '2026-12-18 210000 Alder']],
  Santander: ['From:\u00a001/12/2026\u00a0to\u00a021/12/2026\n\nAccount:\u00a0XXXX XXXX XXXX 1234\n\nDate:\u00a020/12/2026\nDescription:\u00a0CARD PAYMENT TO TESCO ON 19-12-2026\nAmount:\u00a0-12.50\u00a0GBP\nBalance:\u00a0887.50\u00a0GBP\n\nDate:\u00a018/12/2026\nDescription:\u00a0FASTER PAYMENTS RECEIPT FROM ALDER DENTAL\nAmount:\u00a02100.00\u00a0GBP\nBalance:\u00a0900.00\u00a0GBP\n', ['2026-12-20 -1250 Tesco', '2026-12-18 210000 Alder Dental']],
};
for (const [bank, [text, want]] of Object.entries(banks)) test(`csv: ${bank}`, () => { const s = read(text); assert.deepEqual(s.rows.map((r) => `${r.date} ${r.amount} ${r.payee}`), want); assert.equal(s.skipped, 0); assert.ok(s.rows.every((r) => r.currency === 'GBP')); assert.deepEqual(short(`\ufeff${text.replaceAll('\r\n', '\n').replaceAll('\n', '\r\n')}`), want, 'with Windows line ends and a mark at the start'); });

test('the balance is the newest one when it was all on one day, or when the newest day has several', () => {
  const H = 'Date,Description,Amount,Balance\n', rows = ['20/12/2026,Wages,100.00,100.00', '20/12/2026,Shoes,-10.00,90.00', '20/12/2026,Lunch,-5.00,85.00'], of = (all: string[], out = H) => read(out + all.join('\n')).balance!.amount;
  assert.deepEqual([of(rows), of(rows.toReversed()), of(rows.slice(0, 1)), of(['19/12/2026,Rent,-1.00,0.00', ...rows]), of(['19/12/2026,Rent,-1.00,0.00', ...rows].toReversed())], [8500, 8500, 10000, 8500, 8500]);
  const text = (all: string[]) => all.map((r) => { const [d, n, a, b] = r.split(','); return `Date: ${d}\nDescription: ${n}\nAmount: ${a}\nBalance: ${b}\n`; }); assert.deepEqual([of(text(rows), ''), of(text(rows.toReversed()), ''), of(text(['19/12/2026,Rent,-1.00,0.00', ...rows]), '')], [8500, 8500, 8500]);
});
test('the balance is the newest one, whichever way the file runs', () => {
  assert.deepEqual(read(banks['Lloyds, Halifax']![0]).balance, { amount: 88750, currency: 'GBP', day: '2026-12-20' }); assert.deepEqual(read(banks.Starling![0]).balance, { amount: 88750, currency: 'GBP', day: '2026-12-20' }); assert.equal(read(banks.Monzo![0]).balance, undefined);
});
test('an amount that names its own currency is in that one, never taken for the account’s', () => {
  const one = (cell: string, head = 'Amount', currency = 'GBP') => { const s = readStatement(`Date,Description,${head}\n20/12/2026,Shop,"${cell}"\n19/12/2026,Tea,1.00`, { currency, today: '2026-12-21' }); return [s.rows.filter((r) => r.payee === 'Shop').map((r) => `${r.amount} ${r.currency}`)[0] ?? 'none', s.skipped]; };
  for (const [cell, want] of [['12.00 EUR', '1200 EUR'], ['€12.00', '1200 EUR'], ['$12.00', '1200 USD'], ['EUR 12.00', '1200 EUR'], ['-12.00 USD', '-1200 USD'], ['12.00 CAD', '1200 CAD'], ['JPY 1,200', '1200 JPY'], ['£12.00', '1200 GBP'], ['12.00 GBP', '1200 GBP'], ['12.00', '1200 GBP'], ['12.00 DR', '-1200 GBP']] as const) assert.deepEqual(one(cell), [want, 0], cell);
  assert.deepEqual(one('$12.00', 'Amount', 'CAD'), ['1200 CAD', 0]); assert.deepEqual(one('€12.00', 'Amount (GBP)'), ['none', 1], 'two currencies for one amount is neither'); assert.deepEqual(one('£12.00', 'Amount (GBP)'), ['1200 GBP', 0]);
  const col = readStatement('Date,Description,Amount,Currency\n20/12/2026,Shop,€12.00,GBP\n20/12/2026,Cafe,€3.00,EUR', { currency: 'GBP', today: '2026-12-21' }); assert.deepEqual([col.rows.map((r) => `${r.payee} ${r.currency}`), col.skipped], [['Cafe EUR'], 1]);
});
test('a line that can’t be read is counted, not lost quietly; a total isn’t a payment', () => { const s = read('Date,Description,Amount\n20/12/2026,Tesco,-12.50\n19/12/2026,Smudged,???\nTotal,,-12.50\n,,'); assert.equal(s.rows.length, 1); assert.equal(s.skipped, 2); });
test('ofx: the older unclosed kind, and the XML kind', () => {
  const old = 'OFXHEADER:100\nDATA:OFXSGML\nENCODING:USASCII\n\n<OFX><BANKMSGSRSV1><STMTTRNRS><STMTRS><CURDEF>GBP<BANKACCTFROM><ACCTID>12345678</BANKACCTFROM><BANKTRANLIST><DTSTART>20261201<STMTTRN><TRNTYPE>DEBIT<DTPOSTED>20261220000000[0:GMT]<TRNAMT>-12.50<FITID>F1<NAME>TESCO &amp; CO<MEMO>CARD</STMTTRN>\n<STMTTRN>\n<TRNTYPE>CREDIT\n<DTPOSTED>20261218\n<TRNAMT>2100.00\n<FITID>F2\n<NAME>ALDER DENTAL\n</STMTTRN></BANKTRANLIST><LEDGERBAL><BALAMT>887.50<DTASOF>20261221</LEDGERBAL></STMTRS></STMTTRNRS></BANKMSGSRSV1></OFX>';
  const s = read(old); assert.equal(s.kind, 'ofx'); assert.deepEqual(s.rows.map((r) => [r.date, r.amount, r.payee, r.id]), [['2026-12-20', -1250, 'Tesco & Co', 'F1'], ['2026-12-18', 210000, 'Alder Dental', 'F2']]); assert.deepEqual(s.balance, { amount: 88750, currency: 'GBP', day: '2026-12-21' });
  assert.deepEqual(short('<?xml version="1.0"?><?OFX OFXHEADER="200"?><OFX><STMTRS><CURDEF>EUR</CURDEF><BANKTRANLIST><STMTTRN><TRNTYPE>DEBIT</TRNTYPE><DTPOSTED>20261220120000.000[-5:EST]</DTPOSTED><TRNAMT>-5,25</TRNAMT><FITID>9</FITID><MEMO>Café</MEMO></STMTTRN></BANKTRANLIST></STMTRS></OFX>'), ['2026-12-20 -525 Café']);
});
test('qif: British and American dates, and only the bank’s own section', () => {
  assert.deepEqual(short('!Account\nNCurrent\nTBank\n^\n!Type:Bank\nD20/12/2026\nT-12.50\nPTESCO STORES 3214\nLGroceries\n^\nD18/12/2026\nT2,100.00\nMALDER DENTAL\n^\n!Type:Cat\nNGroceries\n^\n'), ['2026-12-20 -1250 Tesco Stores 3214', '2026-12-18 210000 Alder Dental']);
  assert.deepEqual(short("!Type:CCard\nD12/20'26\nT-12.50\nPTesco\n^\nD12/18'26\nT-1.00\nPShop"), ['2026-12-20 -1250 Tesco', '2026-12-18 -100 Shop']);
});
test('things that aren’t statements say so', () => {
  assert.throws(() => read('%PDF-1.7 …'), /PDF/); assert.throws(() => read('PK\u0003\u0004xxxx'), /spreadsheet/); assert.throws(() => read('<!doctype html><p>Sign in'), /web page/); assert.throws(() => read('hello'), /doesn’t look like/); assert.throws(() => read(''), /doesn’t look like/); assert.throws(() => read('Date,Description,Amount\n'), /no payments/); assert.throws(() => read('Date,Description,Amount\n20/12/2026,x,abc'), /None of the payments/);
});
test('hostile files stay text, and don’t take long', () => {
  assert.deepEqual(short('Date,Description,Amount\n20/12/2026,"=cmd|\'/c calc\'!A1",-1.00\n20/12/2026,<img src=x onerror=alert(1)>,-2.00'), ["2026-12-20 -100 =cmd|'/c calc'!A1", '2026-12-20 -200 <img src=x onerror=alert(1)>']);
  const t = performance.now(); for (const s of [`Date,Description,Amount\n${'20/12/2026,"'.repeat(80000)}`, `<OFX>${'<STMTTRN>'.repeat(100000)}`, `Date,Description,Amount\n20/12/2026,${' ,'.repeat(200000)}x,-1`, `Date,Description,Amount\n20/12/2026,${'A '.repeat(300000)}ON,-1`]) try { read(s); } catch { /* refused is fine */ } assert.ok(performance.now() - t < 4000, `${performance.now() - t} ms`);
});
test('money in other currencies keeps its own smallest unit', () => assert.deepEqual(read('Date,Description,Amount,Currency\n2026-12-20,Ramen,"-1,200",JPY\n2026-12-20,Coffee,-3.50,EUR').rows.map((r) => [r.amount, r.currency]), [[-1200, 'JPY'], [-350, 'EUR']]));
