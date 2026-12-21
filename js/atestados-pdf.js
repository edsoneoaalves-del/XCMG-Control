/* Exportação local dos documentos originais. Nenhum arquivo é enviado a terceiros. */
(function (global) {
  'use strict';

  function comeca(bytes, prefixo) {
    return prefixo.every((n, i) => bytes[i] === n);
  }
  function orientacaoJpeg(bytes) {
    // A orientação EXIF é necessária porque o PDF não interpreta essa etiqueta de JPEG.
    const v = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    try {
      for (let p = 2; p + 4 <= bytes.length;) {
        if (bytes[p] !== 0xff) break;
        let marker = bytes[p + 1];
        if (marker === 0xff) { p++; continue; }
        if (marker === 0xda || marker === 0xd9) break;
        const tamanho = v.getUint16(p + 2);
        if (tamanho < 2 || p + 2 + tamanho > bytes.length) break;
        if (marker === 0xe1 && tamanho >= 16 && String.fromCharCode(...bytes.subarray(p + 4, p + 10)) === 'Exif\0\0') {
          const t = p + 10;
          const le = v.getUint16(t) === 0x4949;
          if (v.getUint16(t + 2, le) !== 42) return 1;
          const ifd = t + v.getUint32(t + 4, le);
          if (ifd < t || ifd + 2 > p + 2 + tamanho) return 1;
          const n = v.getUint16(ifd, le);
          for (let i = 0; i < n; i++) {
            const e = ifd + 2 + i * 12;
            if (e + 12 > p + 2 + tamanho) break;
            if (v.getUint16(e, le) === 0x112) {
              const o = v.getUint16(e + 8, le);
              return o >= 1 && o <= 8 ? o : 1;
            }
          }
        }
        p += 2 + tamanho;
      }
    } catch (_) { /* JPEG sem EXIF válido: mantém a orientação nativa. */ }
    return 1;
  }

  async function imagemParaPng(blob) {
    // WEBP/GIF e outros formatos de imagem aceitos pelo navegador; JPEG com EXIF.
    let imagem, url;
    try {
      if (typeof global.createImageBitmap === 'function') {
        try { imagem = await global.createImageBitmap(blob, { imageOrientation: 'from-image' }); }
        catch (_) { /* Alguns navegadores decodificam mais formatos pela tag img. */ }
      }
      if (!imagem) {
        url = URL.createObjectURL(blob);
        imagem = await new Promise((resolve, reject) => {
          const img = new Image();
          img.onload = () => resolve(img);
          img.onerror = () => reject(new Error('Formato de imagem não suportado neste aparelho.'));
          img.src = url;
        });
      }
      const largura = imagem.width, altura = imagem.height;
      if (!largura || !altura || largura * altura > 40000000) throw new Error('Imagem muito grande ou inválida.');
      const canvas = document.createElement('canvas');
      canvas.width = largura;
      canvas.height = altura;
      const ctx = canvas.getContext('2d');
      if (!ctx) throw new Error('Não foi possível converter a imagem.');
      ctx.drawImage(imagem, 0, 0);
      const png = await new Promise((resolve, reject) => canvas.toBlob(b => b ? resolve(b) : reject(new Error('Não foi possível converter a imagem.')), 'image/png'));
      canvas.width = canvas.height = 1;
      return new Uint8Array(await png.arrayBuffer());
    } finally {
      imagem?.close?.();
      if (url) URL.revokeObjectURL(url);
    }
  }

  async function adicionarDocumento(pdf, blob) {
    const bytes = new Uint8Array(await blob.arrayBuffer());
    if (!bytes.length) throw new Error('Arquivo vazio.');
    const { PDFDocument } = global.PDFLib;
    // Cabeçalho PDF normalmente começa no byte 0; alguns produtores adicionam um prefixo.
    const prefixo = String.fromCharCode(...bytes.subarray(0, 1024));
    if (comeca(bytes, [37, 80, 68, 70, 45]) || (!blob.type.startsWith('image/') && prefixo.includes('%PDF-'))) {
      const original = await PDFDocument.load(bytes);
      const paginas = await pdf.copyPages(original, original.getPageIndices());
      if (!paginas.length) throw new Error('PDF sem páginas.');
      paginas.forEach(p => pdf.addPage(p));
      return paginas.length;
    }
    const jpeg = comeca(bytes, [255, 216, 255]);
    const png = comeca(bytes, [137, 80, 78, 71, 13, 10, 26, 10]);
    let imagem;
    if (jpeg && orientacaoJpeg(bytes) === 1) imagem = await pdf.embedJpg(bytes);
    else if (png) imagem = await pdf.embedPng(bytes);
    else {
      const imagemBlob = jpeg ? new Blob([bytes], {type: 'image/jpeg'}) : blob;
      imagem = await pdf.embedPng(await imagemParaPng(imagemBlob));
    }
    if (!imagem.width || !imagem.height) throw new Error('Imagem inválida.');
    // Uma página por imagem, mantendo proporção e sem cortar ou reduzir a resolução.
    const escala = Math.min(595.28 / Math.min(imagem.width, imagem.height), 841.89 / Math.max(imagem.width, imagem.height));
    const largura = imagem.width * escala, altura = imagem.height * escala;
    const pagina = pdf.addPage([largura, altura]);
    pagina.drawImage(imagem, { x: 0, y: 0, width: largura, height: altura });
    return 1;
  }

  global.XcmgAtestadosPDF = { adicionarDocumento, orientacaoJpeg };
})(globalThis);
