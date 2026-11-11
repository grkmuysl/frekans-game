/**
 * `httpie` yerine gecen fetch tabanli adaptor (React Native uyumu icin).
 *
 * colyseus.js matchmaking icin `httpie` kullanir; httpie'nin tarayici (XHR)
 * build'i RN'de `withCredentials` ve XHR kaprisleri yuzunden hata veriyor.
 * RN'in global `fetch`'i sorunsuz calistigi icin ayni sozlesmeyi fetch ile
 * yeniden uyguluyoruz.
 *
 * Sozlesme (colyseus.js/lib/HTTP.js'ten):
 *   httpie[method](url, { headers, body, withCredentials })
 *     -> resolve: { statusCode, statusMessage, data, headers }
 *     -> reject : { statusCode, statusMessage, data }   (>=400)
 *   Cagiran taraf yaniti `.data` olarak okur.
 */
function request(method, url, opts) {
  opts = opts || {};
  // NOT: colyseus getOptions withCredentials=true set eder; RN fetch'te
  // credentials:'include' sifresiz http'de "Network request failed" verir.
  // Matchmaking icin cerez/credential gerekmedigi icin bilerek atliyoruz.
  const init = {
    method: method,
    headers: opts.headers || {},
  };
  if (opts.body !== undefined && method !== 'GET' && method !== 'HEAD') {
    init.body = opts.body;
  }

  return fetch(url, init).then(function (res) {
    return res.text().then(function (text) {
      const contentType = res.headers.get('content-type') || '';
      let data = text;
      if (contentType.indexOf('application/json') !== -1) {
        try {
          data = JSON.parse(text);
        } catch (_e) {
          data = text;
        }
      }
      const result = {
        statusCode: res.status,
        statusMessage: res.statusText,
        data: data,
        headers: res.headers,
      };
      if (res.status >= 400) {
        return Promise.reject(result);
      }
      return result;
    });
  });
}

module.exports = {
  get: function (url, opts) {
    return request('GET', url, opts);
  },
  post: function (url, opts) {
    return request('POST', url, opts);
  },
  put: function (url, opts) {
    return request('PUT', url, opts);
  },
  patch: function (url, opts) {
    return request('PATCH', url, opts);
  },
  del: function (url, opts) {
    return request('DELETE', url, opts);
  },
};
