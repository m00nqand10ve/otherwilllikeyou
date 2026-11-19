/**
 * 统一剧本加载器。页面必须先引入 script/our-story.script.js，
 * 再引入本文件。台词唯一编辑源是 our-story.script.js，这里不含台词。
 *
 * 用法：
 *   OurStory.t("s01-04.034")
 *   OurStory.who("s01-04.034")
 *   const L = OurStory.line("s01-04.034")
 *   OurStory.bank("act2.blackboard.LINES")
 *   OurStory.t("some.id", { name: value })  // 模板 {{name}}
 *
 * 缺失 ID 不会回退到旧硬编码台词，画面上会显示【剧本缺失：id】。
 */
(function (root, factory) {
  var api = factory(root);
  if (typeof module === "object" && module.exports) module.exports = api;
  root.OurStory = api;
})(typeof globalThis !== "undefined" ? globalThis : this, function (root) {
  "use strict";

  function data() {
    var d = root.OUR_STORY_SCRIPT_DATA;
    if (!d || typeof d !== "object") {
      throw new Error("[OurStory] 剧本数据未加载。请先引入 script/our-story.script.js");
    }
    return d;
  }

  function format(text, params) {
    if (text == null) return "";
    var source = String(text);
    if (!params) {
      if (/\{\{\s*[a-zA-Z0-9_]+\s*\}\}/.test(source)) {
        throw new Error("[OurStory] 台词模板缺少参数表：" + source);
      }
      return source;
    }
    return source.replace(/\{\{\s*([a-zA-Z0-9_]+)\s*\}\}/g, function (_, key) {
      if (!Object.prototype.hasOwnProperty.call(params, key)) {
        throw new Error("[OurStory] 台词模板缺少参数 {{" + key + "}}");
      }
      var value = params[key];
      if (value === undefined || value === null) {
        throw new Error("[OurStory] 台词模板参数 {{" + key + "}} 为空");
      }
      return String(value);
    });
  }

  function line(id, params) {
    if (!id) {
      throw new Error("[OurStory] 调用缺少台词 ID");
    }
    var entry = data().lines && data().lines[id];
    if (!entry) {
      var message = "[OurStory] 缺失台词 ID: " + id;
      if (typeof console !== "undefined" && console.error) console.error(message);
      return { id: id, speaker: "系统", text: "【剧本缺失：" + id + "】", missing: true };
    }
    return {
      id: id,
      speaker: entry.speaker || "",
      text: format(entry.text, params),
      missing: false
    };
  }

  function t(id, params) {
    return line(id, params).text;
  }

  function who(id) {
    return line(id).speaker;
  }

  function bank(name) {
    var banks = data().banks;
    if (!banks || !Object.prototype.hasOwnProperty.call(banks, name)) {
      throw new Error("[OurStory] 缺失台词库: " + name);
    }
    return banks[name];
  }

  function has(id) {
    return !!(data().lines && Object.prototype.hasOwnProperty.call(data().lines, id));
  }

  function hasBank(name) {
    return !!(data().banks && Object.prototype.hasOwnProperty.call(data().banks, name));
  }

  return {
    data: data,
    line: line,
    t: t,
    who: who,
    bank: bank,
    has: has,
    hasBank: hasBank,
    format: format,
    version: function () { return data().version; }
  };
});
