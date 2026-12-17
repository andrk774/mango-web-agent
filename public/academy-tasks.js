// Own practice bank. A seed reproduces the same examples and tests after a reload.
const academyBank = (() => {
  const languages = { py: 'Python', js: 'JavaScript', sql: 'SQL · SQLite', cpp:'C++', cs:'C#', java:'Java', php:'PHP', go:'Go' };
  const topics = {
    median: ['Середина тройки', 'Сортировка', 'Базовый'],
    threshold: ['Дни с высокой нагрузкой', 'Условия', 'Базовый'],
    streak: ['Серия без перерыва', 'Последовательности', 'Средний'],
    window: ['Лучший отрезок', 'Скользящее окно', 'Средний'],
    pairs: ['Пары с заданной суммой', 'Словари', 'Продвинутый'],
    balance: ['Лучший период', 'Динамическое программирование', 'Продвинутый'],
    pick: ['Заказы от заданной суммы', 'Фильтрация', 'Базовый'],
    groups: ['Выручка магазинов', 'Группировка', 'Средний'],
    top: ['Лидеры продаж', 'Подзапросы', 'Продвинутый'],
  };
  const list = (lang) =>
    Object.keys(topics).filter((k) => ['pick', 'groups', 'top'].includes(k) === (lang === 'sql'));
  const seed = () => crypto.getRandomValues(new Uint32Array(1))[0];
  function make(lang, kind, id) {
    let state = id;
    const rand = (n) => (state = (Math.imul(state, 1664525) + 1013904223) >>> 0) % n;
    const range = (size, fn) => Array.from({ length: size }, (_, i) => fn(i));
    const num = () => rand(39) - 15;
    const k = 3 + rand(15);
    let prompt, hint, rows, check, schema;
    let args = 'values';
    const sql = lang === 'sql';
    if (sql) {
      schema = 'orders(id INTEGER, shop TEXT, amount INTEGER)';
      if (kind === 'pick') {
        prompt = 'Выведите id заказов на сумму от ' + k + ' включительно, по возрастанию id. Один столбец.';
        hint = 'Сначала отфильтруйте строки через WHERE, потом задайте порядок с ORDER BY.';
        check = (data) => data.filter((r) => r[2] >= k).map((r) => r[0]);
      } else if (kind === 'groups') {
        prompt =
          'Для каждого магазина выведите его название и сумму всех заказов. Отсортируйте по названию магазина.';
        hint = 'Объедините строки через GROUP BY shop и примените SUM к суммам заказов.';
        check = (data) =>
          [...new Set(data.map((r) => r[1]))]
            .sort()
            .map((name) => name + '|' + data.reduce((s, r) => s + (r[1] === name ? r[2] : 0), 0));
      } else {
        prompt =
          'Выведите id и сумму всех заказов с максимальной суммой в своём магазине. Сохраните совпадения. Сортировка по id.';
        hint = 'Сравните сумму заказа с максимумом в подзапросе для того же магазина.';
        check = (data) =>
          data.filter((r) => !data.some((x) => x[1] === r[1] && x[2] > r[2])).map((r) => r[0] + '|' + r[2]);
      }
      rows = range(6, (i) =>
        range([5, 1, 0, 7, 10, 15][i], (j) => [
          j + 1,
          ['A', 'B', 'C'][i === 3 ? 1 : rand(3)],
          j === 0 ? k : i === 3 ? k : rand(26),
        ]),
      );
    } else if (kind === 'median') {
      args = 'a, b, c';
      prompt =
        'Верните медиану трёх целых чисел a, b и c — второе число после сортировки. Числа могут совпадать или быть отрицательными.';
      hint =
        lang === 'py'
          ? 'Отсортируйте список [a, b, c] через sorted и возьмите элемент с индексом 1.'
          : 'Задайте числовое сравнение (x, y) => x - y в sort и возьмите элемент с индексом 1.';
      rows = [
        [k + 5, k - 1, k],
        [k, k, -1],
        [-3, -9, -6],
        [5, 5, 5],
        [0, 12, 2],
        [num(), num(), num()],
      ];
      check = (r) => [...r].sort((a, b) => a - b)[1];
    } else {
      rows = [range(7, num), [k, k - 1, 0, k, k + 1], [], [0], [-4, -5, -1], range(38, num)];
      if (kind === 'threshold') {
        prompt =
          'Список values хранит нагрузку по дням. Верните количество дней с нагрузкой не ниже ' +
          k +
          '. Для пустого списка верните 0.';
        hint = 'Считайте элементы, для которых выполняется сравнение с порогом. Граница включена.';
        check = (r) => r.filter((x) => x >= k).length;
      } else if (kind === 'streak') {
        prompt =
          'Найдите длину самой длинной непрерывной серии значений от ' +
          k +
          ' включительно в списке values. Если таких значений нет, верните 0.';
        hint = 'Храните длину текущей серии и максимум. При разрыве обнуляйте только текущую длину.';
        check = (r) => {
          let best = 0,
            s = 0;
          for (const x of r) {
            s = x >= k ? s + 1 : 0;
            best = Math.max(best, s);
          }
          return best;
        };
      } else if (kind === 'window') {
        const width = 2 + rand(3);
        prompt =
          'Для списка values верните наибольшую сумму ровно ' +
          width +
          ' соседних элементов. Если список короче окна, верните 0.';
        hint =
          'Посчитайте сумму первого окна. При сдвиге вычтите уходящее число и прибавьте новое. Сумма может быть отрицательной.';
        rows[4] = [-5, -2, -8, -1, -3];
        check = (r) =>
          r.length < width
            ? 0
            : Math.max(
                ...range(r.length - width + 1, (i) => r.slice(i, i + width).reduce((a, b) => a + b, 0)),
              );
      } else if (kind === 'pairs') {
        prompt =
          'Верните число пар индексов i < j, для которых values[i] + values[j] равно ' +
          k +
          '. Разные пары с одинаковыми значениями считаются отдельно.';
        hint =
          'Для каждого числа ищите дополнение в словаре частот уже пройденных элементов. Обновляйте счётчик после поиска.';
        rows[3] = [k, k, 0, 0];
        check = (r) => r.reduce((s, x, i) => s + r.slice(i + 1).filter((y) => x + y === k).length, 0);
      } else {
        prompt =
          'В values записаны дневные изменения баланса. Верните максимальную сумму непустого непрерывного отрезка. Для пустого списка верните 0.';
        hint =
          'На каждом шаге решите, выгоднее продолжить отрезок или начать его с текущего числа. Не теряйте максимум при отрицательных значениях.';
        check = (r) =>
          r.length
            ? Math.max(
                ...r.flatMap((_, i) => {
                  let n = 0;
                  return r.slice(i).map((x) => (n += x));
                }),
              )
            : 0;
      }
    }
    const tests = rows.map((r) => {
      if (sql)
        return {
          input: r.map((x) => x.join(' | ')).join('\n') || 'Нет строк',
          setup:
            'CREATE TABLE ' +
            schema +
            ';' +
            r.map(([n, s, v]) => 'INSERT INTO orders VALUES (' + n + ",'" + s + "'," + v + ');').join(''),
          expected: check(r).join('\n'),
        };
      const input = kind === 'median' ? r.join(', ') : JSON.stringify(r).replaceAll(',', ', ');
      return {
        input, values:r,
        call: (lang === 'py' ? 'print' : 'console.log') + '(solve(' + input + '))',
        expected: String(check(r)),
      };
    });
    const triple = kind === 'median';
    const typed = 'int a, int b, int c';
    const method = 'static int solve(' + (triple ? typed : 'int[] values') + ')';
    const signature = {
      cpp:'int solve(' + (triple ? typed : 'vector<int> values') + ')',
      java:method, cs:method,
      php:'function solve(' + (triple ? '$a, $b, $c' : '$values') + ')',
      go:'func solve(' + (triple ? 'a, b, c int' : 'values []int') + ') int',
    }[lang];
    if (signature && triple) hint='Упорядочите три числа попарными сравнениями и верните второе.';
    const starter = signature ? signature + ' {\n  // Ваше решение\n  return 0' + (lang === 'go' ? '' : ';') + '\n}\n' : sql
      ? 'SELECT \nFROM orders\n'
      : lang === 'py'
        ? 'def solve(' + args + '):\n    # Ваше решение\n    pass\n'
        : 'function solve(' + args + ') {\n  // Ваше решение\n}\n';
    return { lang, kind, id, starter, prompt, hint, schema, tests };
  }
  return { languages, topics, list, make, seed };
})();
