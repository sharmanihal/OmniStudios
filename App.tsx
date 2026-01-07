
import React, { useState, useRef, useCallback, useEffect } from 'react';
import { 
  PlusIcon, 
  TrashIcon, 
  ArrowDownTrayIcon,
  PhotoIcon,
  ChevronUpIcon,
  ChevronDownIcon,
  DocumentDuplicateIcon,
  DocumentTextIcon,
  EyeIcon,
  XMarkIcon,
  SparklesIcon,
  ArrowsRightLeftIcon,
  ArrowsPointingInIcon,
  Bars2Icon,
  ScissorsIcon,
  ArrowRightIcon,
  Bars3Icon
} from '@heroicons/react/24/outline';

declare const PDFLib: any;
declare const pdfjsLib: any;

if (typeof window !== 'undefined' && (window as any).pdfjsLib) {
  (window as any).pdfjsLib.GlobalWorkerOptions.workerSrc = 'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js';
}

interface ImageItem {
  id: string;
  url: string;
  file: File;
  width: number;
  height: number;
  compressedUrl?: string;
  compressedSize?: number;
}

interface PDFItem {
  id: string;
  name: string;
  size: number; 
  sizeStr: string;
  file: File;
  url: string; 
}

interface PdfPageImage {
  index: number;
  url: string;
  blob: Blob;
}

type ToolMode = 'images' | 'pdfs' | 'imgToPdf' | 'compressPdf' | 'compressImg' | 'pdfToImg';
type Quality = 'pro' | 'balanced' | 'eco';

const App: React.FC = () => {
  // Always start with 'images' (Merge Images)
  const [activeMode, setActiveMode] = useState<ToolMode>('images');
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);
  const [selectedFileForPreview, setSelectedFileForPreview] = useState<PDFItem | null>(null);
  const [draggedItemIndex, setDraggedItemIndex] = useState<number | null>(null);
  const [dragOverIndex, setDragOverIndex] = useState<number | null>(null);
  
  const [quality, setQuality] = useState<Quality>('pro');
  const [imgToPdfFiles, setImgToPdfFiles] = useState<ImageItem[]>([]);
  const [imgToPdfPreviewUrl, setImgToPdfPreviewUrl] = useState<string | null>(null);

  const [compressPercent, setCompressPercent] = useState<number>(50);
  const [sourcePdf, setSourcePdf] = useState<PDFItem | null>(null);
  const [compressedPdfUrl, setCompressedPdfUrl] = useState<string | null>(null);
  const [resultSizeKb, setResultSizeKb] = useState<number | null>(null);

  // Image Compression State
  const [compressImgFiles, setCompressImgFiles] = useState<ImageItem[]>([]);
  const [compressImgQuality, setCompressImgQuality] = useState<number>(70);

  // PDF to Image State
  const [pdfToImgSource, setPdfToImgSource] = useState<PDFItem | null>(null);
  const [pdfToImgResults, setPdfToImgResults] = useState<PdfPageImage[]>([]);

  const [images, setImages] = useState<ImageItem[]>([]);
  const [direction, setDirection] = useState<'horizontal' | 'vertical'>('horizontal');
  const [spacing, setSpacing] = useState<number>(0);
  const [backgroundColor, setBackgroundColor] = useState<string>('#ffffff');
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);

  const [pdfFiles, setPdfFiles] = useState<PDFItem[]>([]);
  const [pdfPreviewUrl, setPdfPreviewUrl] = useState<string | null>(null);
  const [isProcessing, setIsProcessing] = useState(false);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const pdfInputRef = useRef<HTMLInputElement>(null);
  const imgToPdfInputRef = useRef<HTMLInputElement>(null);
  const compressInputRef = useRef<HTMLInputElement>(null);
  const compressImgInputRef = useRef<HTMLInputElement>(null);
  const pdfToImgInputRef = useRef<HTMLInputElement>(null);

  const formatBytes = (bytes: number) => {
    if (bytes === 0) return '0 Bytes';
    const k = 1024;
    const sizes = ['Bytes', 'KB', 'MB', 'GB'];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + ' ' + sizes[i];
  };

  const processImageFiles = async (files: File[]) => {
    return Promise.all(
      files.map((file) => {
        return new Promise<ImageItem>((resolve) => {
          const reader = new FileReader();
          reader.onload = (event) => {
            const img = new Image();
            img.onload = () => {
              resolve({
                id: Math.random().toString(36).substr(2, 9),
                url: event.target?.result as string,
                file,
                width: img.width,
                height: img.height,
              });
            };
            img.src = event.target?.result as string;
          };
          reader.readAsDataURL(file);
        });
      })
    );
  };

  const handleCompressImages = async () => {
    if (compressImgFiles.length === 0) return;
    setIsProcessing(true);
    try {
      const updatedFiles = await Promise.all(compressImgFiles.map(async (item) => {
        const img = new Image();
        img.src = item.url;
        await new Promise(r => img.onload = r);
        
        const canvas = document.createElement('canvas');
        canvas.width = img.width;
        canvas.height = img.height;
        const ctx = canvas.getContext('2d');
        ctx?.drawImage(img, 0, 0);
        
        const compressedDataUrl = canvas.toDataURL('image/jpeg', compressImgQuality / 100);
        const res = await fetch(compressedDataUrl);
        const blob = await res.blob();
        
        return {
          ...item,
          compressedUrl: compressedDataUrl,
          compressedSize: blob.size
        };
      }));
      setCompressImgFiles(updatedFiles);
    } catch (e) {
      console.error(e);
      alert("Image compression failed.");
    } finally {
      setIsProcessing(false);
    }
  };

  const handlePdfToImgConvert = async () => {
    if (!pdfToImgSource) return;
    setIsProcessing(true);
    try {
      const arrayBuffer = await pdfToImgSource.file.arrayBuffer();
      const loadingTask = (window as any).pdfjsLib.getDocument({ data: arrayBuffer });
      const pdf = await loadingTask.promise;
      const results: PdfPageImage[] = [];

      for (let i = 1; i <= pdf.numPages; i++) {
        const page = await pdf.getPage(i);
        const viewport = page.getViewport({ scale: 2.0 }); 
        const canvas = document.createElement('canvas');
        const context = canvas.getContext('2d');
        if (!context) continue;
        
        canvas.height = viewport.height;
        canvas.width = viewport.width;

        await page.render({ canvasContext: context, viewport }).promise;
        const dataUrl = canvas.toDataURL('image/jpeg', 0.9);
        const res = await fetch(dataUrl);
        const blob = await res.blob();
        results.push({
          index: i,
          url: dataUrl,
          blob
        });
      }
      setPdfToImgResults(results);
    } catch (e) {
      console.error(e);
      alert("Failed to convert PDF to images.");
    } finally {
      setIsProcessing(false);
    }
  };

  const moveImage = (index: number, delta: number) => {
    const newIndex = index + delta;
    if (newIndex < 0 || newIndex >= images.length) return;
    const newImages = [...images];
    const [removed] = newImages.splice(index, 1);
    newImages.splice(newIndex, 0, removed);
    setImages(newImages);
  };

  const removeImage = (id: string) => {
    setImages(prev => prev.filter(img => img.id !== id));
  };

  const handleCompressPdf = async () => {
    if (!sourcePdf) return;
    setIsProcessing(true);
    
    try {
      const { PDFDocument } = PDFLib;
      const arrayBuffer = await sourcePdf.file.arrayBuffer();
      const loadingTask = (window as any).pdfjsLib.getDocument({ data: arrayBuffer });
      const pdf = await loadingTask.promise;

      let baseQuality = Math.max(0.05, compressPercent / 100);
      let baseScale = compressPercent > 70 ? 1.5 : (compressPercent > 30 ? 1.0 : 0.7);

      const newPdfDoc = await PDFDocument.create();

      for (let i = 1; i <= pdf.numPages; i++) {
        const page = await pdf.getPage(i);
        const viewport = page.getViewport({ scale: baseScale });
        
        const canvas = document.createElement('canvas');
        const context = canvas.getContext('2d');
        if (!context) continue;
        canvas.height = viewport.height;
        canvas.width = viewport.width;

        await page.render({ canvasContext: context, viewport }).promise;

        const imgData = canvas.toDataURL('image/jpeg', baseQuality);
        const imgBytes = await fetch(imgData).then(res => res.arrayBuffer());
        const embeddedImg = await newPdfDoc.embedJpg(imgBytes);

        const newPage = newPdfDoc.addPage([viewport.width, viewport.height]);
        newPage.drawImage(embeddedImg, {
          x: 0, y: 0, width: viewport.width, height: viewport.height,
        });
      }

      const finalBytes = await newPdfDoc.save();
      const finalBlob = new Blob([finalBytes], { type: 'application/pdf' });
      
      if (compressedPdfUrl) URL.revokeObjectURL(compressedPdfUrl);
      setCompressedPdfUrl(URL.createObjectURL(finalBlob));
      setResultSizeKb(Math.round(finalBlob.size / 1024));
    } catch (e) {
      console.error("Compression Failure:", e);
      alert("Compression failed.");
    } finally {
      setIsProcessing(false);
    }
  };

  const generateImgToPdf = async () => {
    if (imgToPdfFiles.length === 0) return;
    setIsProcessing(true);
    try {
      const { PDFDocument, PageSizes } = PDFLib;
      const pdfDoc = await PDFDocument.create();
      
      for (const item of imgToPdfFiles) {
        const page = pdfDoc.addPage(PageSizes.A4);
        const { width, height } = page.getSize();
        let imgBytes, image;

        if (quality === 'pro') {
          imgBytes = await item.file.arrayBuffer();
          image = item.file.type === 'image/png' ? await pdfDoc.embedPng(imgBytes) : await pdfDoc.embedJpg(imgBytes);
        } else {
          const canvas = document.createElement('canvas');
          const ctx = canvas.getContext('2d');
          const img = new Image();
          img.src = item.url;
          await new Promise(r => img.onload = r);
          const scale = quality === 'balanced' ? 0.8 : 0.5;
          canvas.width = img.width * scale;
          canvas.height = img.height * scale;
          ctx?.drawImage(img, 0, 0, canvas.width, canvas.height);
          const compressedDataUrl = canvas.toDataURL('image/jpeg', quality === 'balanced' ? 0.7 : 0.4);
          const response = await fetch(compressedDataUrl);
          imgBytes = await response.arrayBuffer();
          image = await pdfDoc.embedJpg(imgBytes);
        }

        const imgDims = image.scaleToFit(width - 40, height - 40);
        page.drawImage(image, {
          x: (width - imgDims.width) / 2, y: (height - imgDims.height) / 2,
          width: imgDims.width, height: imgDims.height,
        });
      }

      const pdfBytes = await pdfDoc.save();
      const blob = new Blob([pdfBytes], { type: 'application/pdf' });
      setImgToPdfPreviewUrl(URL.createObjectURL(blob));
    } catch (e) { console.error(e); } finally { setIsProcessing(false); }
  };

  useEffect(() => {
    if (activeMode === 'imgToPdf') {
      const timer = setTimeout(() => generateImgToPdf(), 300);
      return () => clearTimeout(timer);
    }
  }, [imgToPdfFiles, quality, activeMode]);

  const mergePDFs = async () => {
    if (pdfFiles.length < 2) return;
    setIsProcessing(true);
    try {
      const { PDFDocument } = PDFLib;
      const mergedPdf = await PDFDocument.create();
      for (const item of pdfFiles) {
        const pdfBytes = await item.file.arrayBuffer();
        const pdf = await PDFDocument.load(pdfBytes);
        const copiedPages = await mergedPdf.copyPages(pdf, pdf.getPageIndices());
        copiedPages.forEach((p: any) => mergedPdf.addPage(p));
      }
      const pdfBytes = await mergedPdf.save();
      const blob = new Blob([pdfBytes], { type: 'application/pdf' });
      setPdfPreviewUrl(URL.createObjectURL(blob));
    } catch (e) { console.error(e); } finally { setIsProcessing(false); }
  };

  useEffect(() => { if (pdfFiles.length >= 2) mergePDFs(); else setPdfPreviewUrl(null); }, [pdfFiles]);

  const handleDragDrop = (targetIndex: number, list: any[], setter: (val: any[]) => void) => {
    if (draggedItemIndex === null || draggedItemIndex === targetIndex) return;
    const newList = [...list];
    const itemToMove = newList.splice(draggedItemIndex, 1)[0];
    newList.splice(targetIndex, 0, itemToMove);
    setter(newList);
    setDraggedItemIndex(null);
    setDragOverIndex(null);
  };

  const downloadResult = () => {
    const url = activeMode === 'images' ? previewUrl : (activeMode === 'pdfs' ? pdfPreviewUrl : (activeMode === 'imgToPdf' ? imgToPdfPreviewUrl : (activeMode === 'compressPdf' ? compressedPdfUrl : null)));
    
    if (url) {
      const link = document.createElement('a');
      link.href = url;
      link.download = `omnidownload-${Date.now()}.${activeMode === 'images' ? 'png' : 'pdf'}`;
      link.click();
      return;
    }

    if (activeMode === 'compressImg' && compressImgFiles.length > 0) {
      compressImgFiles.forEach((file) => {
        if (file.compressedUrl) {
          const link = document.createElement('a');
          link.href = file.compressedUrl;
          link.download = `compressed-${file.file.name}`;
          link.click();
        }
      });
      return;
    }

    if (activeMode === 'pdfToImg' && pdfToImgResults.length > 0) {
      pdfToImgResults.forEach((page) => {
        const link = document.createElement('a');
        link.href = page.url;
        link.download = `${pdfToImgSource?.name.replace('.pdf', '') || 'page'}-p${page.index}.jpg`;
        link.click();
      });
      return;
    }
  };

  const generateImagePreview = useCallback(async () => {
    if (images.length === 0) { setPreviewUrl(null); return; }
    const canvas = document.createElement('canvas');
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const loadedImages = await Promise.all(images.map(i => new Promise<HTMLImageElement>(r => {
      const img = new Image(); img.onload = () => r(img); img.src = i.url;
    })));
    let tw = 0, th = 0;
    if (direction === 'horizontal') {
      tw = images.reduce((s, i) => s + i.width, 0) + (images.length - 1) * spacing;
      th = Math.max(...images.map(i => i.height));
    } else {
      tw = Math.max(...images.map(i => i.width));
      th = images.reduce((s, i) => s + i.height, 0) + (images.length - 1) * spacing;
    }
    canvas.width = tw; canvas.height = th;
    ctx.fillStyle = backgroundColor; ctx.fillRect(0, 0, tw, th);
    let cx = 0, cy = 0;
    loadedImages.forEach(img => {
      ctx.drawImage(img, cx, cy);
      direction === 'horizontal' ? cx += img.width + spacing : cy += img.height + spacing;
    });
    setPreviewUrl(canvas.toDataURL('image/png'));
  }, [images, direction, spacing, backgroundColor]);

  useEffect(() => {
    const timer = setTimeout(() => generateImagePreview(), 150);
    return () => clearTimeout(timer);
  }, [images, direction, spacing, backgroundColor, generateImagePreview]);

  const getProjectedSize = () => {
    if (!sourcePdf) return 0;
    const baseSize = sourcePdf.size / 1024;
    return Math.round(baseSize * (compressPercent / 100) * (compressPercent < 50 ? 0.8 : 1.0));
  };

  const getProjectedImgSize = () => {
    if (compressImgFiles.length === 0) return 0;
    const totalSize = compressImgFiles.reduce((acc, f) => acc + f.file.size, 0) / 1024;
    return Math.round(totalSize * (compressImgQuality / 100) * (compressImgQuality < 40 ? 0.6 : 0.9));
  };

  const TOOLS = [
    { id: 'images', icon: ArrowsRightLeftIcon, label: 'Merge Images' },
    { id: 'pdfs', icon: DocumentDuplicateIcon, label: 'Merge PDFs' },
    { id: 'imgToPdf', icon: SparklesIcon, label: 'Images ➔ PDF' },
    { id: 'compressImg', icon: PhotoIcon, label: 'Compress Img' },
    { id: 'compressPdf', icon: ArrowsPointingInIcon, label: 'Compress PDF' },
    { id: 'pdfToImg', icon: ArrowRightIcon, label: 'PDF ➔ JPG' }
  ];

  const getActiveToolLabel = () => {
    return TOOLS.find(t => t.id === activeMode)?.label.toUpperCase() || 'OMNISTUDIO';
  };

  return (
    <div className="min-h-screen bg-[#fcfcfd] font-sans text-slate-900 flex flex-col">
      <header className="bg-white/90 backdrop-blur-xl border-b border-slate-200 sticky top-0 z-50 px-4 md:px-6 py-3 flex items-center justify-between shadow-sm animate-in fade-in slide-in-from-top-4 duration-700">
        <div className="flex items-center gap-2 md:gap-3 group">
          <div className="bg-indigo-600 p-1.5 md:p-2 rounded-xl shadow-indigo-100 shadow-xl group-hover:rotate-6 transition-transform">
            <PhotoIcon className="w-4 h-4 md:w-5 md:h-5 text-white" />
          </div>
          <div>
            <h1 className="text-sm md:text-lg font-black tracking-tight text-slate-900 leading-none">OmniStudio</h1>
            <p className="text-[9px] md:text-[10px] text-indigo-600 font-bold uppercase tracking-widest mt-1 flex items-center gap-1">
              <span className="w-1 h-1 rounded-full bg-indigo-500 animate-pulse" />
              {getActiveToolLabel()}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          {/* Mobile Menu Toggle */}
          <button 
            onClick={() => setIsMobileMenuOpen(true)}
            className="md:hidden p-2 rounded-xl bg-slate-50 text-slate-600 border border-slate-200 active:scale-95 transition-all"
          >
            <Bars3Icon className="w-5 h-5" />
          </button>

          <button
            onClick={downloadResult}
            disabled={isProcessing || (activeMode === 'images' ? images.length === 0 : (activeMode === 'pdfs' ? pdfFiles.length < 2 : (activeMode === 'imgToPdf' ? imgToPdfFiles.length === 0 : (activeMode === 'compressPdf' ? !compressedPdfUrl : (activeMode === 'compressImg' ? compressImgFiles.length === 0 : (activeMode === 'pdfToImg' ? pdfToImgResults.length === 0 : false))))))}
            className="group flex items-center gap-2 px-3 md:px-5 py-2 md:py-2.5 rounded-xl md:rounded-full font-bold transition-all duration-300 text-xs md:text-sm bg-indigo-600 text-white disabled:bg-slate-100 disabled:text-slate-400 hover:bg-indigo-700 hover:shadow-lg hover:shadow-indigo-200 active:scale-95 shadow-md shadow-indigo-100"
          >
            {isProcessing ? <div className="w-3 h-3 md:w-4 md:h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" /> : <ArrowDownTrayIcon className="w-3 h-3 md:w-4 md:h-4" />}
            <span className="hidden sm:inline">{((activeMode === 'compressImg' && compressImgFiles.some(f => f.compressedUrl)) || (activeMode === 'pdfToImg' && pdfToImgResults.length > 0)) ? 'Download All' : 'Download'}</span>
            <span className="sm:hidden">Export</span>
          </button>
        </div>
      </header>

      {/* Mobile Sidebar Navigation */}
      {isMobileMenuOpen && (
        <div className="fixed inset-0 z-[100] md:hidden animate-in fade-in duration-300">
          <div className="absolute inset-0 bg-slate-900/40 backdrop-blur-sm" onClick={() => setIsMobileMenuOpen(false)} />
          <div className="absolute right-0 top-0 bottom-0 w-[280px] bg-white shadow-2xl animate-in slide-in-from-right duration-300 flex flex-col">
            <div className="p-6 border-b flex items-center justify-between bg-slate-50/50">
              <span className="text-xs font-black text-slate-400 uppercase tracking-widest">Select Tool</span>
              <button onClick={() => setIsMobileMenuOpen(false)} className="p-2 hover:bg-slate-100 rounded-full transition-colors">
                <XMarkIcon className="w-6 h-6 text-slate-400" />
              </button>
            </div>
            <div className="flex-1 overflow-y-auto p-4 space-y-2 custom-scrollbar">
              {TOOLS.map(mode => (
                <button 
                  key={mode.id}
                  onClick={() => { setActiveMode(mode.id as ToolMode); setIsMobileMenuOpen(false); }}
                  className={`w-full flex items-center gap-4 p-4 rounded-2xl font-bold text-sm transition-all border ${
                    activeMode === mode.id 
                      ? 'bg-indigo-600 text-white border-indigo-600 shadow-lg shadow-indigo-100' 
                      : 'bg-white text-slate-600 border-slate-100 hover:bg-slate-50'
                  }`}
                >
                  <mode.icon className={`w-5 h-5 ${activeMode === mode.id ? 'text-white' : 'text-slate-400'}`} />
                  {mode.label}
                </button>
              ))}
            </div>
            <div className="p-6 border-t bg-slate-50/50">
              <p className="text-[10px] text-slate-400 font-bold text-center uppercase tracking-widest">OmniStudio Suite v1.2</p>
            </div>
          </div>
        </div>
      )}

      {/* Desktop Tablet Tabs */}
      <nav className="hidden md:block bg-white border-b border-slate-200 sticky top-[61px] z-40">
        <div className="max-w-[1400px] mx-auto px-6 py-3 flex justify-center">
          <div className="inline-flex bg-slate-100/50 p-1 rounded-2xl border border-slate-100 gap-1 overflow-x-auto no-scrollbar">
            {TOOLS.map(mode => (
              <button 
                key={mode.id}
                onClick={() => setActiveMode(mode.id as ToolMode)}
                className={`flex items-center gap-2 px-6 py-2.5 rounded-xl font-bold text-xs transition-all duration-300 ${
                  activeMode === mode.id 
                    ? 'bg-white text-indigo-600 shadow-sm border border-slate-200/50' 
                    : 'text-slate-500 hover:bg-slate-50 hover:text-slate-700'
                }`}
              >
                <mode.icon className={`w-4 h-4 ${activeMode === mode.id ? 'text-indigo-600' : 'text-slate-400'}`} />
                <span className="whitespace-nowrap">{mode.label}</span>
              </button>
            ))}
          </div>
        </div>
      </nav>

      <main className="flex-1 w-full max-w-[1400px] mx-auto p-4 md:p-8 flex flex-col lg:flex-row gap-8">
        <aside className="w-full lg:w-80 xl:w-96 flex-shrink-0 animate-in fade-in slide-in-from-left-8 duration-700">
          <div className="bg-white border border-slate-200 rounded-[2rem] p-6 shadow-sm sticky top-48 md:top-32 hover:shadow-md transition-shadow">
            <div className="flex items-center justify-between mb-6">
              <h2 className="text-xs font-black text-slate-400 uppercase tracking-[0.2em]">Settings</h2>
              <button 
                onClick={() => { setImages([]); setPdfFiles([]); setImgToPdfFiles([]); setSourcePdf(null); setCompressedPdfUrl(null); setResultSizeKb(null); setCompressImgFiles([]); setPdfToImgSource(null); setPdfToImgResults([]); }}
                className="text-[10px] font-bold text-red-500 hover:bg-red-50 px-2 py-1 rounded-lg transition-colors"
              >
                CLEAR ALL
              </button>
            </div>

            {activeMode === 'images' && (
              <div className="space-y-8">
                <section>
                  <label className="block text-[11px] font-bold text-slate-500 mb-3 uppercase tracking-wider">Direction</label>
                  <div className="grid grid-cols-2 gap-2 bg-slate-100 p-1 rounded-2xl text-xs font-bold">
                    <button onClick={() => setDirection('horizontal')} className={`py-3 rounded-xl transition-all ${direction === 'horizontal' ? 'bg-white text-indigo-600 shadow-sm' : 'text-slate-500'}`}>Horizontal</button>
                    <button onClick={() => setDirection('vertical')} className={`py-3 rounded-xl transition-all ${direction === 'vertical' ? 'bg-white text-indigo-600 shadow-sm' : 'text-slate-500'}`}>Vertical</button>
                  </div>
                </section>
                <section>
                  <div className="flex justify-between items-center mb-3 text-[11px] font-bold text-slate-500">
                    <label>Gap Spacing</label>
                    <span className="text-indigo-600">{spacing}PX</span>
                  </div>
                  <input type="range" min="0" max="100" value={spacing} onChange={e => setSpacing(parseInt(e.target.value))} className="w-full h-2 bg-slate-200 rounded-lg appearance-none cursor-pointer accent-indigo-600" />
                </section>
              </div>
            )}

            {activeMode === 'pdfToImg' && (
              <div className="space-y-8">
                <section>
                  <label className="block text-[11px] font-bold text-slate-500 mb-3 uppercase tracking-widest">Extraction</label>
                  <div className="p-4 bg-slate-50 border border-slate-100 rounded-2xl">
                    <p className="text-[10px] text-slate-400 font-bold uppercase mb-2">Instructions</p>
                    <p className="text-[11px] leading-relaxed text-slate-600">Select a PDF to extract its pages as high-quality individual JPEG images.</p>
                  </div>
                </section>

                <div className="space-y-3">
                  <button onClick={() => pdfToImgInputRef.current?.click()} 
                    className="w-full py-3 bg-white border-2 border-indigo-600 text-indigo-600 rounded-2xl text-xs font-bold hover:bg-indigo-50 transition-all flex items-center justify-center gap-2"
                  >
                    <PlusIcon className="w-4 h-4" /> {pdfToImgSource ? 'Change PDF' : 'Select PDF'}
                  </button>
                  {pdfToImgSource && (
                    <button onClick={handlePdfToImgConvert} disabled={isProcessing}
                      className="w-full py-3 bg-indigo-600 text-white rounded-2xl text-xs font-bold hover:shadow-lg hover:bg-indigo-700 transition-all flex items-center justify-center gap-2 shadow-md shadow-indigo-100"
                    >
                      <ArrowRightIcon className="w-4 h-4" /> 
                      {isProcessing ? 'Processing Pages...' : 'Extract All Pages'}
                    </button>
                  )}
                </div>
              </div>
            )}

            {activeMode === 'compressImg' && (
              <div className="space-y-8">
                <section>
                  <div className="flex justify-between items-center mb-4">
                    <label className="text-[11px] font-bold text-slate-500 uppercase tracking-widest">Image Quality</label>
                    <div className="flex items-center gap-2">
                       <span className="text-[12px] font-black text-indigo-600">{compressImgQuality}%</span>
                    </div>
                  </div>
                  <input type="range" min="5" max="100" value={compressImgQuality} 
                    onChange={e => setCompressImgQuality(parseInt(e.target.value))} 
                    className="w-full h-2 bg-slate-200 rounded-lg appearance-none cursor-pointer accent-indigo-600 mb-2" 
                  />
                  <div className="flex justify-between text-[8px] font-bold text-slate-400 px-1 uppercase tracking-tighter">
                    <span>High Compression</span>
                    <span>Best Quality</span>
                  </div>
                </section>

                {compressImgFiles.length > 0 && (
                  <div className="p-4 bg-indigo-50/50 rounded-2xl border border-indigo-100">
                    <div className="flex items-center gap-3 mb-3">
                      <div className="bg-indigo-600 p-1.5 rounded-lg shadow-sm">
                        <PhotoIcon className="w-5 h-5 text-white" />
                      </div>
                      <div className="min-w-0">
                        <p className="text-[10px] font-bold text-slate-900 truncate">{compressImgFiles.length} Assets</p>
                        <p className="text-[9px] text-slate-500 font-mono">Original: {formatBytes(compressImgFiles.reduce((acc, f) => acc + f.file.size, 0))}</p>
                      </div>
                    </div>
                    
                    <div className="pt-3 border-t border-indigo-100 space-y-2">
                      <div className="flex items-center justify-between">
                        <p className="text-[9px] font-bold text-slate-400 uppercase tracking-wider">Projected Size</p>
                        <span className="text-[11px] font-mono font-black text-indigo-600">~{getProjectedImgSize()} KB</span>
                      </div>
                    </div>
                  </div>
                )}
                
                <div className="space-y-3">
                  <button onClick={() => compressImgInputRef.current?.click()} 
                    className="w-full py-3 bg-white border-2 border-indigo-600 text-indigo-600 rounded-2xl text-xs font-bold hover:bg-indigo-50 transition-all flex items-center justify-center gap-2"
                  >
                    <PlusIcon className="w-4 h-4" /> Add Images
                  </button>
                  {compressImgFiles.length > 0 && (
                    <button onClick={handleCompressImages} disabled={isProcessing}
                      className="w-full py-3 bg-indigo-600 text-white rounded-2xl text-xs font-bold hover:shadow-lg hover:bg-indigo-700 transition-all flex items-center justify-center gap-2 shadow-md shadow-indigo-100"
                    >
                      <ScissorsIcon className="w-4 h-4" /> 
                      {isProcessing ? 'Compressing...' : 'Compress Batch'}
                    </button>
                  )}
                </div>
              </div>
            )}

            {activeMode === 'pdfs' && (
              <div className="space-y-4">
                <div className="space-y-2 max-h-[450px] overflow-y-auto custom-scrollbar pr-1 relative">
                  {pdfFiles.map((pdf, idx) => (
                    <div key={pdf.id} draggable="true"
                      onDragStart={() => setDraggedItemIndex(idx)}
                      onDragOver={e => { e.preventDefault(); setDragOverIndex(idx); }}
                      onDrop={e => handleDragDrop(idx, pdfFiles, setPdfFiles)}
                      className={`group bg-white border p-2.5 rounded-2xl flex items-center gap-3 transition-all ${draggedItemIndex === idx ? 'opacity-30' : ''} ${dragOverIndex === idx ? 'border-indigo-500 scale-[0.98]' : 'border-slate-200'}`}
                    >
                      <Bars2Icon className="w-4 h-4 text-slate-300 cursor-grab" />
                      <div className="flex-1 min-w-0">
                        <p className="text-[11px] font-bold text-slate-800 truncate">{pdf.name}</p>
                        <p className="text-[9px] text-slate-400 font-mono">{pdf.sizeStr}</p>
                      </div>
                      <button onClick={() => setSelectedFileForPreview(pdf)} className="p-1 text-slate-400 hover:text-indigo-600"><EyeIcon className="w-4 h-4" /></button>
                      <button onClick={() => setPdfFiles(p => p.filter(f => f.id !== pdf.id))} className="p-1 text-slate-400 hover:text-red-500"><TrashIcon className="w-4 h-4" /></button>
                    </div>
                  ))}
                </div>
                <button onClick={() => pdfInputRef.current?.click()} className="w-full py-3 bg-indigo-600 text-white rounded-2xl text-xs font-bold hover:shadow-lg transition-all flex items-center justify-center gap-2"><PlusIcon className="w-4 h-4" /> Add PDF</button>
              </div>
            )}

            {activeMode === 'imgToPdf' && (
              <div className="space-y-8">
                <section>
                  <label className="block text-[11px] font-bold text-slate-500 mb-3 uppercase">Export Quality</label>
                  <div className="grid grid-cols-3 gap-1 bg-slate-100 p-1 rounded-2xl text-[10px] font-bold">
                    {['pro', 'balanced', 'eco'].map(q => (
                      <button key={q} onClick={() => setQuality(q as Quality)}
                        className={`py-2 rounded-xl transition-all capitalize ${quality === q ? 'bg-white text-indigo-600 shadow-sm' : 'text-slate-500'}`}
                      >
                        {q}
                      </button>
                    ))}
                  </div>
                </section>
                <div className="space-y-2 max-h-[350px] overflow-y-auto custom-scrollbar pr-1 relative">
                  {imgToPdfFiles.map((img, idx) => (
                    <div key={img.id} draggable="true"
                      onDragStart={() => setDraggedItemIndex(idx)}
                      onDragOver={e => { e.preventDefault(); setDragOverIndex(idx); }}
                      onDrop={e => handleDragDrop(idx, imgToPdfFiles, setImgToPdfFiles)}
                      className={`group bg-white border p-2 rounded-2xl flex items-center gap-3 transition-all ${draggedItemIndex === idx ? 'opacity-30' : ''} ${dragOverIndex === idx ? 'border-indigo-500' : 'border-slate-200'}`}
                    >
                      <div className="w-10 h-10 rounded-lg overflow-hidden bg-slate-100 flex-shrink-0">
                        <img src={img.url} className="w-full h-full object-cover" alt="" />
                      </div>
                      <p className="flex-1 text-[10px] font-bold text-slate-800 truncate">Page {idx + 1}</p>
                      <button onClick={() => setImgToPdfFiles(p => p.filter(f => f.id !== img.id))} className="p-1 text-slate-400 hover:text-red-500"><TrashIcon className="w-4 h-4" /></button>
                    </div>
                  ))}
                </div>
                <button onClick={() => imgToPdfInputRef.current?.click()} className="w-full py-3 bg-indigo-600 text-white rounded-2xl text-xs font-bold hover:shadow-lg transition-all flex items-center justify-center gap-2"><PlusIcon className="w-4 h-4" /> Add Images</button>
              </div>
            )}

            {activeMode === 'compressPdf' && (
              <div className="space-y-8">
                <section>
                  <div className="flex justify-between items-center mb-4">
                    <label className="text-[11px] font-bold text-slate-500 uppercase tracking-widest">Compression Level</label>
                    <div className="flex items-center gap-2">
                       <span className="text-[12px] font-black text-indigo-600">{compressPercent}%</span>
                    </div>
                  </div>
                  <input type="range" min="1" max="100" value={compressPercent} 
                    onChange={e => setCompressPercent(parseInt(e.target.value))} 
                    className="w-full h-2 bg-slate-200 rounded-lg appearance-none cursor-pointer accent-indigo-600 mb-2" 
                  />
                  <div className="flex justify-between text-[8px] font-bold text-slate-400 px-1 uppercase tracking-tighter">
                    <span>Smallest Size</span>
                    <span>Best Quality</span>
                  </div>
                </section>

                {sourcePdf && (
                  <div className="p-4 bg-indigo-50/50 rounded-2xl border border-indigo-100">
                    <div className="flex items-center gap-3 mb-3">
                      <div className="bg-indigo-600 p-1.5 rounded-lg shadow-sm">
                        <DocumentTextIcon className="w-5 h-5 text-white" />
                      </div>
                      <div className="min-w-0">
                        <p className="text-[10px] font-bold text-slate-900 truncate">{sourcePdf.name}</p>
                        <p className="text-[9px] text-slate-500 font-mono">Original: {sourcePdf.sizeStr}</p>
                      </div>
                    </div>
                    
                    <div className="pt-3 border-t border-indigo-100 space-y-2">
                      <div className="flex items-center justify-between">
                        <p className="text-[9px] font-bold text-slate-400 uppercase tracking-wider">Projected Size</p>
                        <span className="text-[11px] font-mono font-black text-indigo-600">~{getProjectedSize()} KB</span>
                      </div>
                      
                      {resultSizeKb && (
                        <div className="flex items-center justify-between">
                          <p className="text-[9px] font-bold text-indigo-600 uppercase tracking-wider">Actual Result</p>
                          <span className="text-[11px] font-mono font-black text-slate-900">{resultSizeKb} KB</span>
                        </div>
                      )}
                    </div>
                  </div>
                )}
                
                <div className="space-y-3">
                  <button onClick={() => compressInputRef.current?.click()} 
                    className="w-full py-3 bg-white border-2 border-indigo-600 text-indigo-600 rounded-2xl text-xs font-bold hover:bg-indigo-50 transition-all flex items-center justify-center gap-2"
                  >
                    <PlusIcon className="w-4 h-4" /> {sourcePdf ? 'Replace File' : 'Select PDF'}
                  </button>
                  {sourcePdf && (
                    <button onClick={handleCompressPdf} disabled={isProcessing}
                      className="w-full py-3 bg-indigo-600 text-white rounded-2xl text-xs font-bold hover:shadow-lg hover:bg-indigo-700 transition-all flex items-center justify-center gap-2 shadow-md shadow-indigo-100"
                    >
                      <ArrowsPointingInIcon className="w-4 h-4" /> 
                      {isProcessing ? 'Optimizing...' : 'Apply Compression'}
                    </button>
                  )}
                </div>
              </div>
            )}
          </div>
        </aside>

        <div className="flex-1 space-y-6 animate-in fade-in slide-in-from-right-8 duration-700">
          <div className="bg-white border border-slate-200 rounded-[2.5rem] shadow-sm overflow-hidden flex flex-col h-[600px] md:h-[750px] relative">
            <div className="px-8 py-4 border-b border-slate-100 flex items-center justify-between bg-slate-50/50">
               <h3 className="text-[10px] font-black text-slate-400 uppercase tracking-widest flex items-center gap-2">
                 <div className={`w-2 h-2 rounded-full bg-indigo-500 animate-pulse`} /> 
                 {activeMode === 'pdfToImg' ? 'PDF Page Grid' : (activeMode === 'compressImg' ? 'Image Compression' : 'Live Canvas')}
               </h3>
            </div>
            <div className="flex-1 flex items-center justify-center p-8 bg-slate-50/30 overflow-auto custom-scrollbar">
              {((activeMode === 'images' && !previewUrl) || 
                (activeMode === 'pdfs' && !pdfPreviewUrl) || 
                (activeMode === 'imgToPdf' && !imgToPdfPreviewUrl) || 
                (activeMode === 'compressPdf' && !compressedPdfUrl) ||
                (activeMode === 'pdfToImg' && !pdfToImgSource) ||
                (activeMode === 'compressImg' && compressImgFiles.length === 0)) ? (
                <div onClick={() => {
                  if (activeMode === 'images') fileInputRef.current?.click();
                  else if (activeMode === 'pdfs') pdfInputRef.current?.click();
                  else if (activeMode === 'imgToPdf') imgToPdfInputRef.current?.click();
                  else if (activeMode === 'compressPdf') compressInputRef.current?.click();
                  else if (activeMode === 'compressImg') compressImgInputRef.current?.click();
                  else if (activeMode === 'pdfToImg') pdfToImgInputRef.current?.click();
                }} className="text-center cursor-pointer group p-10">
                   <div className="bg-white w-24 h-24 rounded-[2rem] shadow-xl border border-slate-100 mb-6 mx-auto flex items-center justify-center group-hover:scale-110 transition-all duration-300">
                      <PlusIcon className="w-8 h-8 text-indigo-500" />
                   </div>
                   <h3 className="text-lg font-black text-slate-800">Start Project</h3>
                   <p className="text-slate-400 text-xs font-medium">Upload your assets to begin</p>
                </div>
              ) : (
                <div className="w-full h-full flex flex-wrap items-center justify-center gap-6 relative">
                  {activeMode === 'images' && previewUrl && <img src={previewUrl} className="max-w-full max-h-full object-contain shadow-2xl rounded-lg" alt="" />}
                  {activeMode === 'pdfs' && pdfPreviewUrl && <iframe src={pdfPreviewUrl} className="w-full h-full border-none rounded-xl shadow-lg" title="pdf" />}
                  {activeMode === 'imgToPdf' && imgToPdfPreviewUrl && <iframe src={imgToPdfPreviewUrl} className="w-full h-full border-none rounded-xl shadow-lg" title="img2pdf" />}
                  {activeMode === 'compressPdf' && compressedPdfUrl && <iframe src={compressedPdfUrl} className="w-full h-full border-none rounded-xl shadow-lg" title="compress-preview" />}
                  {activeMode === 'pdfToImg' && !pdfToImgResults.length && pdfToImgSource && (
                    <div className="flex flex-col items-center gap-4 bg-white p-12 rounded-[2rem] border border-slate-200 shadow-xl animate-in zoom-in-95">
                       <DocumentTextIcon className="w-16 h-16 text-indigo-500 opacity-20" />
                       <div className="text-center">
                          <p className="text-sm font-bold text-slate-900">{pdfToImgSource.name}</p>
                          <p className="text-xs text-slate-400 mt-1 uppercase tracking-widest">Ready for extraction</p>
                       </div>
                    </div>
                  )}

                  {(activeMode === 'compressImg' || (activeMode === 'pdfToImg' && pdfToImgResults.length > 0)) && (
                    <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-4 gap-6 p-6 w-full h-full content-start">
                      {activeMode === 'compressImg' ? compressImgFiles.map((file) => (
                        <div key={file.id} className="bg-white rounded-3xl border border-slate-200 overflow-hidden shadow-sm hover:shadow-md transition-shadow">
                          <div className="aspect-square bg-slate-100">
                            <img src={file.compressedUrl || file.url} className="w-full h-full object-cover" alt="" />
                          </div>
                          <div className="p-4 bg-white">
                            <p className="text-[10px] font-bold text-slate-800 truncate mb-1">{file.file.name}</p>
                            <div className="flex justify-between items-center text-[9px] font-mono">
                              <span className="text-slate-400">{formatBytes(file.file.size)}</span>
                              {file.compressedSize && (
                                <span className="text-emerald-500 font-bold">➔ {formatBytes(file.compressedSize)}</span>
                              )}
                            </div>
                          </div>
                        </div>
                      )) : pdfToImgResults.map((page) => (
                        <div key={page.index} className="bg-white rounded-3xl border border-slate-200 overflow-hidden shadow-sm group hover:shadow-xl transition-all duration-300">
                          <div className="aspect-[3/4] bg-slate-100 relative overflow-hidden">
                            <img src={page.url} className="w-full h-full object-cover" alt="" />
                            <div className="absolute inset-0 bg-indigo-900/40 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center backdrop-blur-[2px]">
                               <button 
                                 onClick={() => {
                                   const link = document.createElement('a');
                                   link.href = page.url;
                                   link.download = `${pdfToImgSource?.name.replace('.pdf', '') || 'page'}-p${page.index}.jpg`;
                                   link.click();
                                 }}
                                 className="bg-white text-indigo-600 px-5 py-2.5 rounded-2xl text-[10px] font-black uppercase tracking-widest shadow-xl active:scale-95 transition-transform"
                               >
                                 Download JPG
                               </button>
                            </div>
                          </div>
                          <div className="p-3 text-center bg-white border-t border-slate-50">
                             <span className="text-[10px] font-black text-slate-400 uppercase tracking-widest">Page {page.index}</span>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}
              {isProcessing && (
                <div className="absolute inset-0 bg-white/80 backdrop-blur-md flex flex-col items-center justify-center z-50 animate-in fade-in">
                   <div className="w-12 h-12 border-4 border-indigo-100 border-t-indigo-600 rounded-full animate-spin mb-4" />
                   <p className="text-sm font-black text-indigo-900 uppercase tracking-widest animate-pulse">
                     {activeMode === 'pdfToImg' ? 'Extracting Pages...' : 'Processing...'}
                   </p>
                </div>
              )}
            </div>
          </div>
          {activeMode === 'images' && images.length > 0 && (
            <div className="bg-white border border-slate-200 rounded-[2rem] p-6 shadow-sm">
              <div className="flex items-center justify-between mb-4"><h3 className="text-[10px] font-black text-slate-400 uppercase tracking-widest">Reorder Deck</h3></div>
              <div className="flex gap-4 overflow-x-auto pb-2 custom-scrollbar">
                {images.map((img, idx) => (
                  <div key={img.id} className="relative w-24 h-24 flex-shrink-0 group">
                    <img src={img.url} className="w-full h-full object-cover rounded-2xl border-2 border-slate-100 group-hover:border-indigo-400 transition-all" alt="" />
                    <div className="absolute inset-0 bg-black/40 rounded-2xl opacity-0 group-hover:opacity-100 flex items-center justify-center gap-1 transition-all">
                      <button onClick={() => moveImage(idx, -1)} className="p-1 bg-white rounded-lg hover:text-indigo-600"><ChevronUpIcon className="w-3 h-3 -rotate-90" /></button>
                      <button onClick={() => removeImage(img.id)} className="p-1 bg-red-500 text-white rounded-lg hover:bg-red-600"><TrashIcon className="w-3 h-3" /></button>
                      <button onClick={() => moveImage(idx, 1)} className="p-1 bg-white rounded-lg hover:text-indigo-600"><ChevronDownIcon className="w-3 h-3 -rotate-90" /></button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>

        <input type="file" ref={fileInputRef} onChange={e => processImageFiles(Array.from(e.target.files || [])).then(setImages)} multiple accept="image/*" className="hidden" />
        <input type="file" ref={pdfInputRef} onChange={e => {
          // Cast f to File to avoid "unknown" type errors
          const files = Array.from(e.target.files || []).map((f: any) => ({
            id: Math.random().toString(36).substr(2, 9),
            name: (f as File).name, size: (f as File).size, sizeStr: formatBytes((f as File).size), file: (f as File), url: URL.createObjectURL(f)
          }));
          setPdfFiles(p => [...p, ...files]);
        }} multiple accept="application/pdf" className="hidden" />
        <input type="file" ref={imgToPdfInputRef} onChange={e => processImageFiles(Array.from(e.target.files || [])).then(newImgs => setImgToPdfFiles(p => [...p, ...newImgs]))} multiple accept="image/*" className="hidden" />
        <input type="file" ref={compressImgInputRef} onChange={e => processImageFiles(Array.from(e.target.files || [])).then(newImgs => setCompressImgFiles(p => [...p, ...newImgs]))} multiple accept="image/*" className="hidden" />
        <input type="file" ref={pdfToImgInputRef} onChange={e => {
          const f = e.target.files?.[0];
          if (f) {
            setPdfToImgSource({ id: 'pdf2img', name: f.name, size: f.size, sizeStr: formatBytes(f.size), file: f, url: URL.createObjectURL(f) });
            setPdfToImgResults([]);
          }
        }} accept="application/pdf" className="hidden" />
        <input type="file" ref={compressInputRef} onChange={e => {
          const f = e.target.files?.[0];
          if (f) {
            setSourcePdf({ id: 'src', name: f.name, size: f.size, sizeStr: formatBytes(f.size), file: f, url: URL.createObjectURL(f) });
            setCompressedPdfUrl(null);
            setResultSizeKb(null);
          }
        }} accept="application/pdf" className="hidden" />
      </main>

      {selectedFileForPreview && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-sm">
           <div className="bg-white w-full max-w-4xl h-[90vh] rounded-[2.5rem] shadow-2xl overflow-hidden flex flex-col animate-in zoom-in-95">
              <div className="p-6 border-b flex items-center justify-between">
                <h3 className="text-sm font-black uppercase text-slate-900">{selectedFileForPreview.name}</h3>
                <button onClick={() => setSelectedFileForPreview(null)} className="p-2 hover:bg-slate-100 rounded-full"><XMarkIcon className="w-6 h-6" /></button>
              </div>
              <iframe src={selectedFileForPreview.url} className="flex-1" title="preview" />
           </div>
        </div>
      )}

      <footer className="py-10 text-center border-t border-slate-100 bg-white">
         <p className="text-[10px] text-slate-400 font-black tracking-[0.4em] uppercase">Private • Secure • OmniStudio Suite</p>
      </footer>

      <style dangerouslySetInnerHTML={{ __html: `
        /* Professional Thin Scrollbars */
        ::-webkit-scrollbar { 
          width: 3px; 
          height: 3px; 
        }
        ::-webkit-scrollbar-track { 
          background: transparent; 
        }
        ::-webkit-scrollbar-thumb { 
          background: #cbd5e1; /* slate-300 */
          border-radius: 10px;
          transition: background 0.2s ease;
        }
        ::-webkit-scrollbar-thumb:hover { 
          background: #94a3b8; /* slate-400 */
        }
        
        .custom-scrollbar { 
          scrollbar-width: thin; 
          scrollbar-color: #cbd5e1 transparent; 
        }
        
        input[type="range"]::-webkit-slider-thumb {
          -webkit-appearance: none; height: 18px; width: 18px; border-radius: 50%;
          background: #4f46e5; border: 3px solid white; box-shadow: 0 4px 6px rgba(0,0,0,0.1);
        }
        @keyframes fadeIn { from { opacity: 0; } to { opacity: 1; } }
        @keyframes zoomIn { from { transform: scale(0.95); opacity: 0; } to { transform: scale(1); opacity: 1; } }
        @keyframes slideInFromRight { from { transform: translateX(100%); } to { transform: translateX(0); } }
        .animate-in { animation-duration: 400ms; animation-fill-mode: both; }
        .fade-in { animation-name: fadeIn; }
        .zoom-in-95 { animation-name: zoomIn; }
        .slide-in-from-right { animation-name: slideInFromRight; }
        
        /* Hide scrollbar for special cases */
        .no-scrollbar::-webkit-scrollbar {
          display: none;
        }
        .no-scrollbar {
          -ms-overflow-style: none;
          scrollbar-width: none;
        }
      `}} />
    </div>
  );
};

export default App;
