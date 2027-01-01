# Changelog

All notable changes to this project will be documented in this file. See [standard-version](https://github.com/conventional-changelog/standard-version) for commit guidelines.

### [2.6.4](https://github.com/mdevils/html-entities/compare/v2.6.3...v2.6.4) (2027-01-01)


### Bug Fixes

* encode carriage returns in extensive mode ([b1e113b](https://github.com/mdevils/html-entities/commit/b1e113b7622c99261382abd35351a2f37682047e))
* preserve malformed numeric entities in decodeEntity() ([f12ed8b](https://github.com/mdevils/html-entities/commit/f12ed8b72a3dabce4ccd858f3d4eab7d92f02d1a))

### [2.6.3](https://github.com/mdevils/html-entities/compare/v2.6.2...v2.6.3) (2026-12-27)


### Bug Fixes

* do not encode C1 controls as numeric references in HTML levels ([#124](https://github.com/mdevils/html-entities/issues/124)) ([c857216](https://github.com/mdevils/html-entities/commit/c857216437431bfda4d785418ef0ac4551d2ea40))

### [2.6.2](https://github.com/mdevils/html-entities/compare/v2.6.1...v2.6.2) (2026-12-25)


### Bug Fixes

* avoid encoding U+2329 and U+232A as HTML5 lang and rang ([#118](https://github.com/mdevils/html-entities/issues/118)) ([32edc58](https://github.com/mdevils/html-entities/commit/32edc58e187165df583b48b0ff2f7a735ec6a709))
* decode C1 control references as is in XML ([#122](https://github.com/mdevils/html-entities/issues/122)) ([7f1ad0d](https://github.com/mdevils/html-entities/commit/7f1ad0d2cbd288627c2777cc0185611680f7e4fc))
* decode numeric entities followed by = in attribute scope ([#120](https://github.com/mdevils/html-entities/issues/120)) ([ba44962](https://github.com/mdevils/html-entities/commit/ba449622d2d5d0785c932594cd328ac024965645))
* encode all control characters in nonAsciiPrintable modes ([#123](https://github.com/mdevils/html-entities/issues/123)) ([0b20dfa](https://github.com/mdevils/html-entities/commit/0b20dfa8e4e2babdfec392fdb7568672a705658d))
* preserve unknown entities in decodeEntity() ([#121](https://github.com/mdevils/html-entities/issues/121)) ([dbd5524](https://github.com/mdevils/html-entities/commit/dbd5524fea59c107bfbe0ec173d899dab91a58af))
* use es2015 target to avoid inlined __assign helper ([#117](https://github.com/mdevils/html-entities/issues/117)) ([a380206](https://github.com/mdevils/html-entities/commit/a380206375c0a1ae4b5a596d1c9299fbeab7001c))

### [2.6.1](https://github.com/mdevils/html-entities/compare/v2.6.0...v2.6.1) (2026-12-20)


### Bug Fixes

* avoid failing on numbers in decode(), fixes [#97](https://github.com/mdevils/html-entities/issues/97) ([#105](https://github.com/mdevils/html-entities/issues/105)) ([f84a0fc](https://github.com/mdevils/html-entities/commit/f84a0fcd894649639b534eebdfe37c8ffdae9bb9))
* decode HTML5 lang and rang to mathematical angle brackets ([b13e756](https://github.com/mdevils/html-entities/commit/b13e756d76f1b63be75486cbf5979c55183bb431))
* decode numeric references to surrogate code points as U+FFFD ([#102](https://github.com/mdevils/html-entities/issues/102)) ([1b73ea4](https://github.com/mdevils/html-entities/commit/1b73ea4f678b59e0cedc15bd8e6ae9b5eb4bff81)), closes [#xD800](https://github.com/mdevils/html-entities/issues/xD800)
* **decode:** decode the maximum valid code point (U+10FFFF) ([#104](https://github.com/mdevils/html-entities/issues/104)) ([ae29833](https://github.com/mdevils/html-entities/commit/ae298333032992f611d7d68a8b73713a2edd574c)), closes [#102](https://github.com/mdevils/html-entities/issues/102)

## [2.6.0](https://github.com/mdevils/html-entities/compare/v2.5.6...v2.6.0) (2025-03-30)


### Features

* refactor build to add ESM export ([1e7071a](https://github.com/mdevils/html-entities/commit/1e7071aa53a26de8c408c0456bc1313cd8b8bd53))
* support ESM, fixes [#95](https://github.com/mdevils/html-entities/issues/95) ([a466440](https://github.com/mdevils/html-entities/commit/a4664403c3a2df66c4c29a5253d510a75967f103))

### [2.5.6](https://github.com/mdevils/html-entities/compare/v2.5.5...v2.5.6) (2025-03-30)


### Bug Fixes

* significantly reduce package size ([72c7819](https://github.com/mdevils/html-entities/commit/72c78196a24c7c942367aeac248cd0f73a3e8b20))

### [2.5.5](https://github.com/mdevils/html-entities/compare/v2.5.4...v2.5.5) (2025-03-28)


### Bug Fixes

* incorrect typescript dependency ([adb6176](https://github.com/mdevils/html-entities/commit/adb61760607179251d9249ac22ed556289bdce3a))

### [2.5.4](https://github.com/mdevils/html-entities/compare/v2.5.3...v2.5.4) (2025-03-28)


### Bug Fixes

* avoid failing on numbers, fixes [#97](https://github.com/mdevils/html-entities/issues/97) ([421fd99](https://github.com/mdevils/html-entities/commit/421fd993dc50c173bd28bc22363d3e455e9c84ad))

### [2.5.3](https://github.com/mdevils/html-entities/compare/v2.5.2...v2.5.3) (2025-03-23)


### Bug Fixes

* improve encoding performance ([f4d14e2](https://github.com/mdevils/html-entities/commit/f4d14e2bd3038d8af5b98321c5021ccc346fa936))

2.5.0
-----

* Include source maps into the npm package.

2.4.0
-----

* Introduce `nonAsciiPrintableOnly` mode.

2.3.5
-----

 * Reduce unnecessarily long RegExps.  

2.3.4
-----

 * Fix the problem decoding HTML5 entities those names are part of HTML4 entities. 

2.3.3
-----

 * `package.json`: specify `sideEffects: false`

2.3.2
-----

 * Minimize data files, remove unnecessary files.

2.3.1
-----

 * Improve performance of `encode()`, `decode()` and `decodeEntity()` by using function inlining.
 * Fix decoding HEX HTML entities in some cases.

2.3.0
-----

 * Add flow types.

2.2.0
-----

 * A fast `decodeEntity()` method to decode a single HTML entity.

2.1.1
-----

 * Speed up both `encode()` and `decode()` methods.

2.1.0
-----

 * Add `extensive` mode to `encode()` method. This mode encodes all non-printable characters, non-ASCII characters and all characters with named references.

2.0.6
-----

 * Handle invalid numeric HTML entities: mimic browser behaviour.

2.0.5
-----

 * Handling behaviour of ambiguous ampersands.

2.0.4
-----

 * Fix webpack build warning.

2.0.3
-----

 * Handle invalid numeric HTML entities.

2.0.2
-----

 * Handle `null` and `undefined` text values.

2.0.1
-----

 * Fix decoding numeric HTML entities.

2.0.0
-----

 * Performance was greatly improved.
 * New API: simpler and more flexible.

   `htmlEntitiesInstance.encode(text)` -> `encode(text)`

   Before:

   ```js
   import {AllHtmlEntities} from 'html-entities';

   const entities = new AllHtmlEntities();
   console.log(
       entities.encode('<Hello & World>')
   );
   ```

   After:

   ```js
   import {encode} from 'html-entities';

   console.log(
       encode('<Hello & World>')
   );
   ```

   ---

   `instance.encodeNonASCII(text)` -> `encode(text, {mode: 'nonAscii'})`

   Before:

   ```js
   import {AllHtmlEntities} from 'html-entities';

   const entities = new AllHtmlEntities();
   console.log(
       entities.encodeNonASCII('& © ∆')
   );
   ```

   After:

   ```js
   import {encode} from 'html-entities';

   console.log(
       encode('& © ∆', {mode: 'nonAscii'})
   );
   ```

   ---

   `instance.encodeNonASCII(text)` -> `encode(text, {mode: 'nonAsciiPrintable'})`

   Before:

   ```js
   import {AllHtmlEntities} from 'html-entities';

   const entities = new AllHtmlEntities();
   console.log(
       entities.encodeNonASCII('& © ∆ \x01')
   );
   ```

   After:

   ```js
   import {encode} from 'html-entities';

   console.log(
       encode('& © ∆ \x01', {mode: 'nonAsciiPrintable'})
   );
   ```

   ---

   `instance.decode(text)` -> `decode(text)`

   Before:

   ```js
   import {AllHtmlEntities} from 'html-entities';

   const entities = new AllHtmlEntities();
   console.log(
       entities.decode('&lt;&gt;&amp;')
   );
   ```

   After:

   ```js
   import {decode} from 'html-entities';

   console.log(
       decode('&lt;&gt;&amp;')
   );
   ```

   ---

   Different XML/HTML versions are now implemented via options instead of different classes.

   Before:

   ```js
   import {XmlEntities, Html4Entities, Html5Entities, AllHtmlEntities} from 'html-entities';

   const xmlEntities = new XmlEntities();
   const html4Entities = new Html4Entities();
   const html5Entities = new Html5Entities();
   const allHtmlEntities = new AllHtmlEntities();

   console.log(xmlEntities.encode('<>&'));
   console.log(html4Entities.encode('<>&©'));
   console.log(html5Entities.encode('<>&©℞'));
   console.log(allHtmlEntities.encode('<>&©℞'));

   console.log(xmlEntities.decode('&lt;&gt;&amp;'));
   console.log(html4Entities.decode('&lt;&gt;&amp;&copy;'));
   console.log(html5Entities.decode('&lt;&gt;&amp;&copy;&rx;'));
   console.log(allHtmlEntities.decode('&lt;&gt;&amp;&copy;&rx;'));
   ```

   After:

   ```js
   import {encode, decode} from 'html-entities';

   console.log(encode('<>&', {level: 'xml'}));
   console.log(encode('<>&©', {level: 'html4', mode: 'nonAscii'}));
   console.log(encode('<>&©℞', {level: 'html5', mode: 'nonAscii'}));
   console.log(encode('<>&©℞', {level: 'all', mode: 'nonAscii'}));

   console.log(decode('&lt;&gt;&amp;', {level: 'xml'}));
   console.log(decode('&lt;&gt;&amp;&copy;', {level: 'html4'}));
   console.log(decode('&lt;&gt;&amp;&copy;&rx;', {level: 'html5'}));
   console.log(decode('&lt;&gt;&amp;&copy;&rx;', {level: 'all'}));
   ```
