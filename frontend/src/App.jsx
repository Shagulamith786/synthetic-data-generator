import React, { useState, useRef, useEffect } from 'react';
import { Upload, Database, Settings, Download, Sparkles, AlertCircle, CheckCircle2, Loader2, FileText, AlertTriangle, Filter, Eye, EyeOff, ChevronRight, ChevronLeft, ExternalLink, Search, X } from 'lucide-react';

const SyntheticDataGenerator = () => {
  const [schemaFile, setSchemaFile] = useState(null);
  const [sampleDataFiles, setSampleDataFiles] = useState({});
  const [recordCounts, setRecordCounts] = useState({});
  const [generatedData, setGeneratedData] = useState(null);
  const [isGenerating, setIsGenerating] = useState(false);
  const [uploadStatus, setUploadStatus] = useState({ schema: false, samples: 0 });
  const [error, setError] = useState(null);
  const [fileFormat, setFileFormat] = useState('csv');
  
  // Error injection state
  const [injectDateErrors, setInjectDateErrors] = useState(false);
  const [injectStringErrors, setInjectStringErrors] = useState(false);
  const [errorPercentage, setErrorPercentage] = useState(5);
  const [errorLogs, setErrorLogs] = useState([]);

  // New states for enhanced features
  const [activeTab, setActiveTab] = useState('preview'); // 'preview' or 'errors'
  const [selectedTable, setSelectedTable] = useState(null);
  const [previewData, setPreviewData] = useState({});
  const [highlightedRows, setHighlightedRows] = useState({});
  const [filterTable, setFilterTable] = useState('all');
  const [filterColumn, setFilterColumn] = useState('all');
  const [searchTerm, setSearchTerm] = useState('');
  const [currentPage, setCurrentPage] = useState(1);
  const [itemsPerPage, setItemsPerPage] = useState(20);
  const [showErroredOnly, setShowErroredOnly] = useState(false);
  
  const errorTableRef = useRef(null);
  const previewTableRefs = useRef({});

  // Parse generated data for preview
  useEffect(() => {
    if (generatedData) {
      const parsedData = {};
      const highlighted = {};
      const errorRows = {};
      
      Object.keys(generatedData).forEach(table => {
        if (fileFormat === 'csv') {
          const lines = generatedData[table].split('\n').filter(line => line.trim());
          if (lines.length > 0) {
            const headers = lines[0].split(',').map(h => h.trim());
            const data = [];
            
            for (let i = 1; i < lines.length; i++) {
              const values = lines[i].split(',').map(v => v.trim());
              const row = {};
              headers.forEach((header, index) => {
                // Ensure proper data alignment
                const value = values[index] || '';
                // Clean up the value - remove any extra whitespace or newlines
                row[header] = value.replace(/\n/g, ' ').trim();
              });
              data.push(row);
              
              // Check if this row has errors
              const tableErrors = errorLogs.filter(e => e.table === table && e.generated_row === i - 1);
              if (tableErrors.length > 0) {
                if (!highlighted[table]) highlighted[table] = [];
                highlighted[table].push(i - 1);
                errorRows[`${table}-${i-1}`] = tableErrors;
              }
            }
            parsedData[table] = data;
          }
        } else {
          parsedData[table] = generatedData[table];
          // Check for errors in JSON format
          generatedData[table].forEach((row, index) => {
            const tableErrors = errorLogs.filter(e => e.table === table && e.generated_row === index);
            if (tableErrors.length > 0) {
              if (!highlighted[table]) highlighted[table] = [];
              highlighted[table].push(index);
              errorRows[`${table}-${index}`] = tableErrors;
            }
          });
        }
      });
      
      setPreviewData(parsedData);
      setHighlightedRows(highlighted);
      if (Object.keys(parsedData).length > 0 && !selectedTable) {
        setSelectedTable(Object.keys(parsedData)[0]);
      }
    }
  }, [generatedData, fileFormat, errorLogs]);

  // Filter error logs
  const filteredErrorLogs = errorLogs.filter(error => {
    if (filterTable !== 'all' && error.table !== filterTable) return false;
    if (filterColumn !== 'all' && error.column !== filterColumn) return false;
    if (searchTerm && !error.error_message.toLowerCase().includes(searchTerm.toLowerCase()) &&
        !error.column.toLowerCase().includes(searchTerm.toLowerCase())) return false;
    return true;
  });

  // Get unique tables and columns for filters
  const uniqueTables = Array.from(new Set(errorLogs.map(e => e.table)));
  const uniqueColumns = Array.from(new Set(
    errorLogs
      .filter(e => filterTable === 'all' || e.table === filterTable)
      .map(e => e.column)
  ));

  // Pagination
  const totalPages = Math.ceil(filteredErrorLogs.length / itemsPerPage);
  const paginatedErrors = filteredErrorLogs.slice(
    (currentPage - 1) * itemsPerPage,
    currentPage * itemsPerPage
  );

  const handleSchemaUpload = async (e) => {
    const file = e.target.files[0];
    if (file) {
      try {
        const text = await file.text();
        const schema = JSON.parse(text);
        setSchemaFile(schema);
        setUploadStatus(prev => ({ ...prev, schema: true }));
        
        const counts = {};
        Object.keys(schema.tables).forEach(table => {
          counts[table] = 100;
        });
        setRecordCounts(counts);
        setError(null);
      } catch (err) {
        setError('Invalid JSON schema file');
      }
    }
  };

  const handleSampleDataUpload = async (e) => {
    const files = Array.from(e.target.files);
    const newSampleData = { ...sampleDataFiles };
    
    for (const file of files) {
      try {
        const text = await file.text();
        let tableName = file.name.replace('_sample.csv', '').replace('_sample.json', '');
        
        if (file.name.endsWith('.csv')) {
          newSampleData[tableName] = text;
        } else if (file.name.endsWith('.json')) {
          const data = JSON.parse(text);
          if (data.length > 0) {
            const headers = Object.keys(data[0]);
            const csvLines = [headers.join(',')];
            data.forEach(row => {
              const values = headers.map(h => row[h] !== null && row[h] !== undefined ? row[h] : '');
              csvLines.push(values.join(','));
            });
            newSampleData[tableName] = csvLines.join('\n');
          }
        }
      } catch (err) {
        setError(`Error parsing ${file.name}`);
      }
    }
    
    setSampleDataFiles(newSampleData);
    setUploadStatus(prev => ({ ...prev, samples: Object.keys(newSampleData).length }));
  };

  const generateData = async () => {
    if (!schemaFile || Object.keys(sampleDataFiles).length === 0) {
      setError('Please upload schema and sample data first');
      return;
    }

    setIsGenerating(true);
    setError(null);
    setErrorLogs([]);
    setPreviewData({});
    setHighlightedRows({});

    try {
      const response = await fetch('/api/generate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          schema: schemaFile,
          sampleDataCSV: sampleDataFiles,
          recordCounts: recordCounts,
          outputFormat: fileFormat,
          error_config: {
            enabled: injectDateErrors || injectStringErrors,
            error_percentage: errorPercentage / 100,
            error_types: [
              ...(injectDateErrors ? ["date"] : []),
              ...(injectStringErrors ? ["string_length"] : [])
            ]
          }
        })
      });

      const result = await response.json();
      setGeneratedData(result.data);
      setErrorLogs(result.error_logs || []);
      setActiveTab('preview');
    } catch (err) {
      setError('Generation failed: ' + err.message);
    } finally {
      setIsGenerating(false);
    }
  };

  const downloadData = (tableName) => {
    if (!generatedData || !generatedData[tableName]) return;
    
    let content, mimeType, extension;
    
    if (fileFormat === 'csv') {
      content = generatedData[tableName];
      mimeType = 'text/csv';
      extension = 'csv';
    } else {
      content = JSON.stringify(generatedData[tableName], null, 2);
      mimeType = 'application/json';
      extension = 'json';
    }
    
    const blob = new Blob([content], { type: mimeType });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${tableName}_generated.${extension}`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const downloadAllData = () => {
    if (!generatedData) return;
    
    const zipData = {
      generated_data: generatedData,
      error_logs: errorLogs,
      generation_info: {
        timestamp: new Date().toISOString(),
        tables: Object.keys(generatedData),
        error_injection: {
          date_errors: injectDateErrors,
          string_errors: injectStringErrors,
          percentage: errorPercentage
        }
      }
    };
    
    const content = JSON.stringify(zipData, null, 2);
    const blob = new Blob([content], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `synthetic_data_package_${Date.now()}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const downloadErrorLogs = () => {
    const content = JSON.stringify(errorLogs, null, 2);
    const blob = new Blob([content], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `error_logs_${Date.now()}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const scrollToRow = (table, rowIndex) => {
    setActiveTab('preview');
    setSelectedTable(table);
    
    setTimeout(() => {
      const rowId = `row-${table}-${rowIndex}`;
      const element = document.getElementById(rowId);
      if (element) {
        element.scrollIntoView({ behavior: 'smooth', block: 'center' });
        element.style.backgroundColor = 'rgba(245, 158, 11, 0.3)';
        setTimeout(() => {
          element.style.backgroundColor = '';
        }, 2000);
      }
    }, 100);
  };

  const getRowErrors = (table, rowIndex) => {
    return errorLogs.filter(error => error.table === table && error.generated_row === rowIndex);
  };

  // Enhanced column alignment helper
  const renderTableCell = (value, columnName, rowIndex, table) => {
    const isErrorCell = getRowErrors(table, rowIndex).some(e => e.column === columnName);
    const displayValue = value === null || value === undefined ? '' : String(value);
    
    return (
      <td 
        key={columnName}
        className="tooltip"
        style={{ 
          color: isErrorCell ? '#f59e0b' : '#e0e6ed',
          maxWidth: '200px',
          overflow: 'hidden',
          textOverflow: 'ellipsis',
          whiteSpace: 'nowrap',
          padding: '10px 12px',
          borderBottom: '1px solid rgba(255, 255, 255, 0.05)',
          backgroundColor: isErrorCell ? 'rgba(245, 158, 11, 0.1)' : 'transparent'
        }}
        title={displayValue}
      >
        {displayValue.length > 30 ? `${displayValue.substring(0, 30)}...` : displayValue}
      </td>
    );
  };

  const tableNames = schemaFile ? Object.keys(schemaFile.tables) : [];

  return (
    <div style={{
      minHeight: '100vh',
      background: 'linear-gradient(135deg, #0a0e27 0%, #1a1f3a 50%, #2a1f3a 100%)',
      fontFamily: "'Outfit', 'Segoe UI', sans-serif",
      color: '#e0e6ed',
      position: 'relative',
      overflow: 'hidden'
    }}>
      {/* Animated background particles */}
      <div style={{
        position: 'absolute',
        width: '100%',
        height: '100%',
        opacity: 0.1,
        background: `
          radial-gradient(circle at 20% 50%, rgba(120, 119, 198, 0.3) 0%, transparent 50%),
          radial-gradient(circle at 80% 80%, rgba(255, 119, 198, 0.3) 0%, transparent 50%),
          radial-gradient(circle at 40% 20%, rgba(119, 198, 255, 0.3) 0%, transparent 50%)
        `,
        animation: 'pulse 8s ease-in-out infinite'
      }} />

      <style>{`
        @import url('https://fonts.googleapis.com/css2?family=Outfit:wght@300;400;600;700&family=JetBrains+Mono:wght@400;600&display=swap');
        
        @keyframes pulse {
          0%, 100% { opacity: 0.1; }
          50% { opacity: 0.2; }
        }
        
        @keyframes slideIn {
          from { 
            opacity: 0;
            transform: translateY(20px);
          }
          to {
            opacity: 1;
            transform: translateY(0);
          }
        }
        
        @keyframes glow {
          0%, 100% { box-shadow: 0 0 20px rgba(120, 119, 198, 0.3); }
          50% { box-shadow: 0 0 40px rgba(120, 119, 198, 0.6); }
        }

        .upload-area {
          border: 2px dashed rgba(120, 119, 198, 0.4);
          border-radius: 16px;
          padding: 32px;
          text-align: center;
          cursor: pointer;
          transition: all 0.3s cubic-bezier(0.4, 0, 0.2, 1);
          background: rgba(15, 20, 40, 0.6);
          backdrop-filter: blur(10px);
        }
        
        .upload-area:hover {
          border-color: rgba(120, 119, 198, 0.8);
          background: rgba(20, 25, 50, 0.8);
          transform: translateY(-2px);
        }
        
        .upload-area.active {
          border-color: #7877c6;
          background: rgba(120, 119, 198, 0.1);
          animation: glow 2s ease-in-out infinite;
        }

        .card {
          background: rgba(15, 20, 40, 0.7);
          backdrop-filter: blur(20px);
          border-radius: 20px;
          padding: 32px;
          border: 1px solid rgba(120, 119, 198, 0.2);
          animation: slideIn 0.6s ease-out;
          box-shadow: 0 8px 32px rgba(0, 0, 0, 0.3);
        }

        .btn {
          padding: 14px 28px;
          border-radius: 12px;
          border: none;
          font-weight: 600;
          font-size: 15px;
          cursor: pointer;
          transition: all 0.3s cubic-bezier(0.4, 0, 0.2, 1);
          font-family: 'Outfit', sans-serif;
          display: inline-flex;
          align-items: center;
          gap: 8px;
        }

        .btn-primary {
          background: linear-gradient(135deg, #7877c6 0%, #a277c6 100%);
          color: white;
          box-shadow: 0 4px 20px rgba(120, 119, 198, 0.4);
        }

        .btn-primary:hover:not(:disabled) {
          transform: translateY(-2px);
          box-shadow: 0 8px 30px rgba(120, 119, 198, 0.6);
        }

        .btn-primary:disabled {
          opacity: 0.5;
          cursor: not-allowed;
        }

        .btn-secondary {
          background: rgba(120, 119, 198, 0.2);
          color: #b8c1ec;
          border: 1px solid rgba(120, 119, 198, 0.4);
        }

        .btn-secondary:hover {
          background: rgba(120, 119, 198, 0.3);
          border-color: rgba(120, 119, 198, 0.6);
        }

        .btn-warning {
          background: rgba(245, 158, 11, 0.2);
          color: #fbbf24;
          border: 1px solid rgba(245, 158, 11, 0.4);
        }

        .btn-warning:hover {
          background: rgba(245, 158, 11, 0.3);
          border-color: rgba(245, 158, 11, 0.6);
        }

        input[type="number"] {
          background: rgba(15, 20, 40, 0.6);
          border: 1px solid rgba(120, 119, 198, 0.3);
          border-radius: 8px;
          padding: 10px 14px;
          color: #e0e6ed;
          font-family: 'JetBrains Mono', monospace;
          font-size: 14px;
          transition: all 0.3s ease;
          width: 120px;
        }

        input[type="number"]:focus {
          outline: none;
          border-color: #7877c6;
          box-shadow: 0 0 0 3px rgba(120, 119, 198, 0.2);
        }

        .status-badge {
          display: inline-flex;
          align-items: center;
          gap: 6px;
          padding: 6px 14px;
          border-radius: 20px;
          font-size: 13px;
          font-weight: 600;
        }

        .status-success {
          background: rgba(34, 197, 94, 0.2);
          color: #4ade80;
          border: 1px solid rgba(34, 197, 94, 0.3);
        }

        .status-warning {
          background: rgba(251, 191, 36, 0.2);
          color: #fbbf24;
          border: 1px solid rgba(251, 191, 36, 0.3);
        }

        .table-row {
          display: flex;
          justify-content: space-between;
          align-items: center;
          padding: 16px 20px;
          background: rgba(15, 20, 40, 0.4);
          border-radius: 12px;
          margin-bottom: 12px;
          border: 1px solid rgba(120, 119, 198, 0.2);
          transition: all 0.3s ease;
        }

        .table-row:hover {
          background: rgba(20, 25, 50, 0.6);
          border-color: rgba(120, 119, 198, 0.4);
          transform: translateX(4px);
        }

        .format-toggle {
          display: flex;
          gap: 8px;
          background: rgba(15, 20, 40, 0.6);
          padding: 4px;
          border-radius: 8px;
          border: 1px solid rgba(120, 119, 198, 0.3);
        }

        .format-option {
          padding: 8px 16px;
          border-radius: 6px;
          cursor: pointer;
          transition: all 0.3s ease;
          font-size: 13px;
          font-weight: 600;
        }

        .format-option.active {
          background: linear-gradient(135deg, #7877c6 0%, #a277c6 100%);
          color: white;
        }

        .format-option:not(.active) {
          color: #b8c1ec;
        }

        .format-option:not(.active):hover {
          background: rgba(120, 119, 198, 0.2);
        }

        .checkbox-container {
          display: flex;
          align-items: center;
          gap: 10px;
          margin-bottom: 12px;
          cursor: pointer;
        }

        .checkbox-container input[type="checkbox"] {
          width: 18px;
          height: 18px;
          accent-color: #7877c6;
          cursor: pointer;
        }

        .checkbox-label {
          font-size: 14px;
          color: #e0e6ed;
          cursor: pointer;
        }

        .slider-container {
          margin-top: 20px;
          padding: 20px;
          background: rgba(15, 20, 40, 0.4);
          border-radius: 12px;
          border: 1px solid rgba(120, 119, 198, 0.2);
        }

        .slider-label {
          display: flex;
          justify-content: space-between;
          margin-bottom: 10px;
          font-size: 14px;
          color: '#b8c1ec';
        }

        .slider-value {
          font-weight: 600;
          color: #7877c6;
        }

        input[type="range"] {
          width: 100%;
          height: 6px;
          border-radius: 3px;
          background: rgba(120, 119, 198, 0.2);
          outline: none;
          -webkit-appearance: none;
        }

        input[type="range"]::-webkit-slider-thumb {
          -webkit-appearance: none;
          width: 20px;
          height: 20px;
          border-radius: 50%;
          background: #7877c6;
          cursor: pointer;
          box-shadow: 0 0 10px rgba(120, 119, 198, 0.5);
        }

        .error-table {
          width: 100%;
          border-collapse: collapse;
          margin-top: 10px;
          font-size: 13px;
        }

        .error-table th {
          background: rgba(120, 119, 198, 0.1);
          color: #b8c1ec;
          padding: 12px 16px;
          text-align: left;
          font-weight: 600;
          border-bottom: 1px solid rgba(120, 119, 198, 0.3);
        }

        .error-table td {
          padding: 12px 16px;
          border-bottom: 1px solid rgba(255, 255, 255, 0.05);
          color: #e0e6ed;
          max-width: 300px;
          overflow: hidden;
          text-overflow: ellipsis;
          white-space: nowrap;
        }

        .error-table tr.error-row {
          cursor: pointer;
        }

        .error-table tr.error-row:hover {
          background: rgba(120, 119, 198, 0.1);
        }

        .preview-table {
          width: 100%;
          border-collapse: collapse;
          margin-top: 10px;
          font-size: 12px;
          table-layout: fixed;
        }

        .preview-table th {
          background: rgba(120, 119, 198, 0.1);
          color: #b8c1ec;
          padding: 10px 12px;
          text-align: left;
          font-weight: 600;
          border-bottom: 1px solid rgba(120, 119, 198, 0.3);
          position: sticky;
          top: 0;
          overflow: hidden;
          text-overflow: ellipsis;
          white-space: nowrap;
        }

        .preview-table td {
          padding: 10px 12px;
          border-bottom: 1px solid rgba(255, 255, 255, 0.05);
          color: #e0e6ed;
          max-width: 200px;
          overflow: hidden;
          text-overflow: ellipsis;
          white-space: nowrap;
        }

        .preview-table tr.error-highlight {
          background: rgba(245, 158, 11, 0.1);
          border-left: 3px solid #f59e0b;
        }

        .preview-table tr.error-highlight:hover {
          background: rgba(245, 158, 11, 0.2);
        }

        .tab-container {
          display: flex;
          border-bottom: 1px solid rgba(120, 119, 198, 0.3);
          margin-bottom: 20px;
        }

        .tab {
          padding: 12px 24px;
          cursor: pointer;
          font-weight: 600;
          font-size: 14px;
          color: #b8c1ec;
          border-bottom: 2px solid transparent;
          transition: all 0.3s ease;
          display: flex;
          align-items: center;
          gap: 8px;
        }

        .tab:hover {
          color: #e0e6ed;
        }

        .tab.active {
          color: #7877c6;
          border-bottom-color: #7877c6;
          background: rgba(120, 119, 198, 0.1);
        }

        .badge {
          padding: 2px 8px;
          border-radius: 12px;
          font-size: 11px;
          font-weight: 600;
        }

        .badge-error {
          background: rgba(239, 68, 68, 0.2);
          color: #fca5a5;
        }

        .badge-success {
          background: rgba(34, 197, 94, 0.2);
          color: #4ade80;
        }

        .badge-warning {
          background: rgba(245, 158, 11, 0.2);
          color: #fbbf24;
        }

        .filter-container {
          display: flex;
          gap: 12px;
          margin-bottom: 20px;
          flex-wrap: wrap;
          align-items: center;
        }

        .filter-select {
          background: rgba(15, 20, 40, 0.6);
          border: 1px solid rgba(120, 119, 198, 0.3);
          border-radius: 8px;
          padding: 8px 12px;
          color: #e0e6ed;
          font-size: 13px;
          min-width: 150px;
        }

        .search-input {
          background: rgba(15, 20, 40, 0.6);
          border: 1px solid rgba(120, 119, 198, 0.3);
          border-radius: 8px;
          padding: 8px 12px;
          color: #e0e6ed;
          font-size: 13px;
          flex: 1;
          min-width: 200px;
        }

        .pagination {
          display: flex;
          justify-content: center;
          align-items: center;
          gap: 8px;
          margin-top: 20px;
        }

        .page-btn {
          background: rgba(15, 20, 40, 0.6);
          border: 1px solid rgba(120, 119, 198, 0.3);
          border-radius: 6px;
          padding: 6px 12px;
          color: #e0e6ed;
          cursor: pointer;
          font-size: 13px;
        }

        .page-btn:hover:not(:disabled) {
          background: rgba(120, 119, 198, 0.2);
        }

        .page-btn:disabled {
          opacity: 0.5;
          cursor: not-allowed;
        }

        .page-number {
          padding: 6px 12px;
          color: #b8c1ec;
          font-size: 13px;
        }

        .stats-card {
          background: rgba(15, 20, 40, 0.4);
          border-radius: 12px;
          padding: 16px;
          border: 1px solid rgba(120, 119, 198, 0.2);
        }

        .tooltip {
          position: relative;
          display: inline-block;
        }

        .tooltip .tooltiptext {
          visibility: hidden;
          background-color: rgba(15, 20, 40, 0.9);
          color: #e0e6ed;
          text-align: center;
          padding: 8px 12px;
          border-radius: 6px;
          position: absolute;
          z-index: 1;
          bottom: 125%;
          left: 50%;
          transform: translateX(-50%);
          white-space: nowrap;
          font-size: 12px;
          border: 1px solid rgba(120, 119, 198, 0.3);
        }

        .tooltip:hover .tooltiptext {
          visibility: visible;
        }
      `}</style>

      <div style={{ 
        maxWidth: '1400px', 
        margin: '0 auto', 
        padding: '40px 20px',
        position: 'relative',
        zIndex: 1
      }}>
        {/* Header */}
        <div style={{ textAlign: 'center', marginBottom: '60px' }}>
          <div style={{ 
            display: 'flex', 
            alignItems: 'center', 
            justifyContent: 'center',
            gap: '16px',
            marginBottom: '16px'
          }}>
            <Database size={48} style={{ color: '#7877c6' }} />
            <h1 style={{ 
              fontSize: '48px', 
              fontWeight: '700',
              margin: 0,
              background: 'linear-gradient(135deg, #7877c6 0%, #a277c6 100%)',
              WebkitBackgroundClip: 'text',
              WebkitTextFillColor: 'transparent',
              letterSpacing: '-0.02em'
            }}>
              Synthetic Data Generator
            </h1>
          </div>
          <p style={{ 
            fontSize: '18px', 
            color: '#b8c1ec',
            maxWidth: '600px',
            margin: '0 auto',
            fontWeight: '300'
          }}>
            Generate realistic synthetic data with error injection
          </p>
        </div>

        {/* Error Alert */}
        {error && (
          <div style={{
            background: 'rgba(239, 68, 68, 0.1)',
            border: '1px solid rgba(239, 68, 68, 0.3)',
            borderRadius: '12px',
            padding: '16px 20px',
            marginBottom: '24px',
            display: 'flex',
            alignItems: 'center',
            gap: '12px',
            color: '#fca5a5'
          }}>
            <AlertCircle size={20} />
            <span>{error}</span>
          </div>
        )}

        {/* Format Selection */}
        <div style={{ marginBottom: '32px', textAlign: 'center' }}>
          <div style={{ marginBottom: '12px', color: '#b8c1ec', fontSize: '14px' }}>
            Output Format:
          </div>
          <div className="format-toggle" style={{ display: 'inline-flex' }}>
            <div 
              className={`format-option ${fileFormat === 'csv' ? 'active' : ''}`}
              onClick={() => setFileFormat('csv')}
            >
              <FileText size={16} style={{ display: 'inline', marginRight: '6px' }} />
              CSV
            </div>
            <div 
              className={`format-option ${fileFormat === 'json' ? 'active' : ''}`}
              onClick={() => setFileFormat('json')}
            >
              <Database size={16} style={{ display: 'inline', marginRight: '6px' }} />
              JSON
            </div>
          </div>
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '32px', marginBottom: '32px' }}>
          {/* Schema Upload */}
          <div className="card">
            <h2 style={{ 
              fontSize: '24px', 
              fontWeight: '600',
              marginBottom: '8px',
              display: 'flex',
              alignItems: 'center',
              gap: '10px'
            }}>
              <Settings size={24} style={{ color: '#7877c6' }} />
              Schema Definition
            </h2>
            <p style={{ color: '#b8c1ec', fontSize: '14px', marginBottom: '24px' }}>
              Upload your database schema (JSON format only)
            </p>
            
            <label className={`upload-area ${uploadStatus.schema ? 'active' : ''}`}>
              <input 
                type="file" 
                accept=".json"
                onChange={handleSchemaUpload}
                style={{ display: 'none' }}
              />
              <Upload size={32} style={{ margin: '0 auto 12px', color: '#7877c6' }} />
              <div style={{ fontSize: '16px', fontWeight: '600', marginBottom: '6px' }}>
                {uploadStatus.schema ? 'Schema Loaded ✓' : 'Click to upload schema.json'}
              </div>
              <div style={{ fontSize: '13px', color: '#b8c1ec' }}>
                JSON file with table definitions
              </div>
            </label>

            {uploadStatus.schema && (
              <div style={{ marginTop: '16px' }}>
                <span className="status-badge status-success">
                  <CheckCircle2 size={14} />
                  {tableNames.length} tables loaded
                </span>
              </div>
            )}
          </div>

          {/* Sample Data Upload */}
          <div className="card">
            <h2 style={{ 
              fontSize: '24px', 
              fontWeight: '600',
              marginBottom: '8px',
              display: 'flex',
              alignItems: 'center',
              gap: '10px'
            }}>
              <Database size={24} style={{ color: '#a277c6' }} />
              Sample Data
            </h2>
            <p style={{ color: '#b8c1ec', fontSize: '14px', marginBottom: '24px' }}>
              Upload sample data (CSV or JSON format)
            </p>
            
            <label className={`upload-area ${uploadStatus.samples > 0 ? 'active' : ''}`}>
              <input 
                type="file" 
                accept=".csv,.json"
                multiple
                onChange={handleSampleDataUpload}
                style={{ display: 'none' }}
              />
              <Upload size={32} style={{ margin: '0 auto 12px', color: '#a277c6' }} />
              <div style={{ fontSize: '16px', fontWeight: '600', marginBottom: '6px' }}>
                {uploadStatus.samples > 0 
                  ? `${uploadStatus.samples} sample files loaded ✓` 
                  : 'Click to upload sample data'}
              </div>
              <div style={{ fontSize: '13px', color: '#b8c1ec' }}>
                CSV or JSON files (one per table)
              </div>
            </label>

            {uploadStatus.samples > 0 && (
              <div style={{ marginTop: '16px' }}>
                <span className="status-badge status-success">
                  <CheckCircle2 size={14} />
                  {uploadStatus.samples} tables with samples
                </span>
              </div>
            )}
          </div>
        </div>

        {/* Generation Configuration */}
        {tableNames.length > 0 && (
          <div className="card" style={{ marginBottom: '32px' }}>
            <h2 style={{ 
              fontSize: '24px', 
              fontWeight: '600',
              marginBottom: '24px',
              display: 'flex',
              alignItems: 'center',
              gap: '10px'
            }}>
              <Sparkles size={24} style={{ color: '#7877c6' }} />
              Generation Settings
            </h2>

            <div style={{ display: 'grid', gap: '12px' }}>
              {tableNames.map((tableName, index) => (
                <div key={tableName} className="table-row" style={{
                  animationDelay: `${index * 0.1}s`
                }}>
                  <div>
                    <div style={{ fontWeight: '600', fontSize: '16px', marginBottom: '4px' }}>
                      {tableName}
                    </div>
                    <div style={{ fontSize: '13px', color: '#b8c1ec', fontFamily: 'JetBrains Mono' }}>
                      {schemaFile.tables[tableName].columns.length} columns
                    </div>
                  </div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                    <label style={{ fontSize: '14px', color: '#b8c1ec' }}>Records:</label>
                    <input
                      type="number"
                      min="1"
                      max="10000"
                      value={recordCounts[tableName] || 100}
                      onChange={(e) => setRecordCounts({
                        ...recordCounts,
                        [tableName]: parseInt(e.target.value) || 100
                      })}
                    />
                  </div>
                </div>
              ))}
            </div>

            {/* Error Injection Section */}
            <div style={{ marginTop: '32px', paddingTop: '24px', borderTop: '1px solid rgba(120, 119, 198, 0.2)' }}>
              <h3 style={{ 
                fontSize: '20px', 
                fontWeight: '600',
                marginBottom: '16px',
                color: '#e0e6ed',
                display: 'flex',
                alignItems: 'center',
                gap: '10px'
              }}>
                <AlertTriangle size={20} style={{ color: '#f59e0b' }} />
                Error Injection
              </h3>

              <div style={{ marginBottom: '20px' }}>
                <label className="checkbox-container">
                  <input
                    type="checkbox"
                    checked={injectDateErrors}
                    onChange={(e) => setInjectDateErrors(e.target.checked)}
                  />
                  <span className="checkbox-label">Inject date errors</span>
                </label>

                <label className="checkbox-container">
                  <input
                    type="checkbox"
                    checked={injectStringErrors}
                    onChange={(e) => setInjectStringErrors(e.target.checked)}
                  />
                  <span className="checkbox-label">Inject string length errors</span>
                </label>
              </div>

              <div className="slider-container">
                <div className="slider-label">
                  <span>Error Percentage</span>
                  <span className="slider-value">{errorPercentage}%</span>
                </div>
                <input
                  type="range"
                  min="0"
                  max="20"
                  value={errorPercentage}
                  onChange={(e) => setErrorPercentage(Number(e.target.value))}
                />
                <div style={{ display: 'flex', justifyContent: 'space-between', marginTop: '5px' }}>
                  <span style={{ fontSize: '12px', color: '#b8c1ec' }}>0</span>
                  <span style={{ fontSize: '12px', color: '#b8c1ec' }}>20</span>
                </div>
              </div>
            </div>

            <div style={{ marginTop: '32px', textAlign: 'center' }}>
              <button 
                className="btn btn-primary"
                onClick={generateData}
                disabled={isGenerating || !uploadStatus.schema || uploadStatus.samples === 0}
                style={{ fontSize: '16px', padding: '16px 40px' }}
              >
                {isGenerating ? (
                  <>
                    <Loader2 size={20} style={{ animation: 'spin 1s linear infinite' }} />
                    Generating...
                  </>
                ) : (
                  <>
                    <Sparkles size={20} />
                    Generate Synthetic Data
                  </>
                )}
              </button>
            </div>
          </div>
        )}

        {/* Results Section with Tabs */}
        {generatedData && (
          <div className="card" style={{ marginBottom: '32px' }}>
            <div className="tab-container">
              <div 
                className={`tab ${activeTab === 'preview' ? 'active' : ''}`}
                onClick={() => setActiveTab('preview')}
              >
                <Eye size={18} />
                Data Preview
                {Object.keys(highlightedRows).length > 0 && (
                  <span className="badge badge-warning" style={{ marginLeft: '8px' }}>
                    {Object.values(highlightedRows).flat().length} errors
                  </span>
                )}
              </div>
              <div 
                className={`tab ${activeTab === 'errors' ? 'active' : ''}`}
                onClick={() => setActiveTab('errors')}
              >
                <AlertTriangle size={18} />
                Error Data
                {errorLogs.length > 0 && (
                  <span className="badge badge-error" style={{ marginLeft: '8px' }}>
                    {errorLogs.length}
                  </span>
                )}
              </div>
            </div>

            {activeTab === 'preview' ? (
              <>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '20px' }}>
                  <h2 style={{ fontSize: '24px', fontWeight: '600', margin: 0 }}>
                    Generated Data Preview
                  </h2>
                  <div style={{ display: 'flex', gap: '12px' }}>
                    <button 
                      className="btn btn-secondary"
                      onClick={() => setShowErroredOnly(!showErroredOnly)}
                    >
                      {showErroredOnly ? <EyeOff size={16} /> : <Eye size={16} />}
                      {showErroredOnly ? 'Show All Rows' : 'Show Only Errors'}
                    </button>
                    <button 
                      className="btn btn-primary"
                      onClick={downloadAllData}
                    >
                      <Download size={16} />
                      Download All Data
                    </button>
                  </div>
                </div>

                {/* Table Selection */}
                <div style={{ marginBottom: '20px' }}>
                  <div style={{ display: 'flex', gap: '12px', flexWrap: 'wrap' }}>
                    {Object.keys(previewData).map(table => (
                      <button
                        key={table}
                        className={`btn ${selectedTable === table ? 'btn-primary' : 'btn-secondary'}`}
                        onClick={() => setSelectedTable(table)}
                        style={{ padding: '8px 16px' }}
                      >
                        {table}
                        {highlightedRows[table] && (
                          <span className="badge badge-warning" style={{ marginLeft: '8px' }}>
                            {highlightedRows[table].length}
                          </span>
                        )}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Preview Table */}
                {selectedTable && previewData[selectedTable] && previewData[selectedTable].length > 0 && (
                  <div style={{ 
                    maxHeight: '500px', 
                    overflow: 'auto',
                    border: '1px solid rgba(120, 119, 198, 0.2)',
                    borderRadius: '8px',
                    backgroundColor: 'rgba(15, 20, 40, 0.4)'
                  }}>
                    <table className="preview-table">
                      <thead>
                        <tr>
                          <th style={{ width: '60px', textAlign: 'center' }}>Row</th>
                          {Object.keys(previewData[selectedTable][0]).map(column => (
                            <th 
                              key={column}
                              style={{ 
                                maxWidth: '200px',
                                overflow: 'hidden',
                                textOverflow: 'ellipsis',
                                whiteSpace: 'nowrap'
                              }}
                              title={column}
                            >
                              {column}
                            </th>
                          ))}
                          <th style={{ width: '80px', textAlign: 'center' }}>Status</th>
                        </tr>
                      </thead>
                      <tbody>
                        {previewData[selectedTable]
                          .filter((row, index) => !showErroredOnly || highlightedRows[selectedTable]?.includes(index))
                          .slice(0, 100) // Limit preview to 100 rows
                          .map((row, index) => {
                            const hasError = highlightedRows[selectedTable]?.includes(index);
                            const rowErrors = getRowErrors(selectedTable, index);
                            
                            return (
                              <tr 
                                key={index} 
                                id={`row-${selectedTable}-${index}`}
                                className={hasError ? 'error-highlight' : ''}
                                style={{
                                  backgroundColor: hasError ? 'rgba(245, 158, 11, 0.05)' : 'transparent',
                                  transition: 'background-color 0.3s ease'
                                }}
                              >
                                <td style={{ 
                                  fontFamily: 'JetBrains Mono', 
                                  color: '#b8c1ec',
                                  textAlign: 'center',
                                  fontWeight: '600',
                                  padding: '10px 12px',
                                  borderBottom: '1px solid rgba(255, 255, 255, 0.05)'
                                }}>
                                  {index}
                                </td>
                                {Object.entries(row).map(([key, value]) => {
                                  const isErrorCell = rowErrors.some(e => e.column === key);
                                  const displayValue = value === null || value === undefined ? '' : String(value);
                                  
                                  return (
                                    <td 
                                      key={key}
                                      style={{ 
                                        color: isErrorCell ? '#f59e0b' : '#e0e6ed',
                                        maxWidth: '200px',
                                        overflow: 'hidden',
                                        textOverflow: 'ellipsis',
                                        whiteSpace: 'nowrap',
                                        padding: '10px 12px',
                                        borderBottom: '1px solid rgba(255, 255, 255, 0.05)',
                                        backgroundColor: isErrorCell ? 'rgba(245, 158, 11, 0.1)' : 'transparent',
                                        borderRight: isErrorCell ? '2px solid #f59e0b' : 'none'
                                      }}
                                      title={displayValue}
                                    >
                                      {displayValue.length > 50 ? `${displayValue.substring(0, 50)}...` : displayValue}
                                    </td>
                                  );
                                })}
                                <td style={{ textAlign: 'center', padding: '10px 12px', borderBottom: '1px solid rgba(255, 255, 255, 0.05)' }}>
                                  {hasError ? (
                                    <span className="badge badge-warning" style={{ padding: '2px 8px', borderRadius: '4px' }}>
                                      Error
                                    </span>
                                  ) : (
                                    <span className="badge badge-success" style={{ padding: '2px 8px', borderRadius: '4px' }}>
                                      Valid
                                    </span>
                                  )}
                                </td>
                              </tr>
                            );
                          })}
                      </tbody>
                    </table>
                    {previewData[selectedTable].length > 100 && (
                      <div style={{ 
                        padding: '12px', 
                        textAlign: 'center', 
                        color: '#b8c1ec', 
                        fontSize: '13px',
                        borderTop: '1px solid rgba(120, 119, 198, 0.2)',
                        backgroundColor: 'rgba(15, 20, 40, 0.6)'
                      }}>
                        Showing first 100 rows of {previewData[selectedTable].length} total rows
                      </div>
                    )}
                  </div>
                )}

                {/* Download Individual Tables */}
                <div style={{ marginTop: '24px' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '16px' }}>
                    <h3 style={{ fontSize: '16px', fontWeight: '600', color: '#b8c1ec' }}>
                      Download Generated Tables
                    </h3>
                    <div style={{ fontSize: '13px', color: '#b8c1ec' }}>
                      {Object.keys(generatedData).length} tables available
                    </div>
                  </div>
                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(300px, 1fr))', gap: '12px' }}>
                    {Object.keys(generatedData).map(tableName => {
                      const recordCount = fileFormat === 'csv' 
                        ? generatedData[tableName].split('\n').length - 1
                        : generatedData[tableName].length;
                      const errorCount = highlightedRows[tableName]?.length || 0;
                      
                      return (
                        <div key={tableName} className="stats-card">
                          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '8px' }}>
                            <div style={{ fontWeight: '600', fontSize: '14px' }}>{tableName}</div>
                            {errorCount > 0 && (
                              <span className="badge badge-warning">{errorCount} errors</span>
                            )}
                          </div>
                          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                            <div style={{ fontSize: '12px', color: '#b8c1ec' }}>
                              {recordCount} records • {fileFormat.toUpperCase()}
                            </div>
                            <button 
                              className="btn btn-secondary"
                              onClick={() => downloadData(tableName)}
                              style={{ padding: '6px 12px', fontSize: '12px' }}
                            >
                              <Download size={14} />
                              Download
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              </>
            ) : (
              <>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '20px' }}>
                  <h2 style={{ fontSize: '24px', fontWeight: '600', margin: 0 }}>
                    Error Data
                  </h2>
                  <div style={{ display: 'flex', gap: '12px' }}>
                    <button 
                      className="btn btn-warning"
                      onClick={downloadErrorLogs}
                    >
                      <Download size={16} />
                      Download Error Logs
                    </button>
                  </div>
                </div>

                {/* Stats */}
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: '16px', marginBottom: '24px' }}>
                  <div className="stats-card">
                    <div style={{ fontSize: '12px', color: '#b8c1ec', marginBottom: '8px' }}>Total Errors</div>
                    <div style={{ fontSize: '24px', fontWeight: '600', color: '#f59e0b' }}>{errorLogs.length}</div>
                  </div>
                  <div className="stats-card">
                    <div style={{ fontSize: '12px', color: '#b8c1ec', marginBottom: '8px' }}>Affected Tables</div>
                    <div style={{ fontSize: '24px', fontWeight: '600', color: '#7877c6' }}>{uniqueTables.length}</div>
                  </div>
                  <div className="stats-card">
                    <div style={{ fontSize: '12px', color: '#b8c1ec', marginBottom: '8px' }}>Affected Columns</div>
                    <div style={{ fontSize: '24px', fontWeight: '600', color: '#a277c6' }}>{uniqueColumns.length}</div>
                  </div>
                  <div className="stats-card">
                    <div style={{ fontSize: '12px', color: '#b8c1ec', marginBottom: '8px' }}>Error Rate</div>
                    <div style={{ fontSize: '24px', fontWeight: '600', color: '#4ade80' }}>{errorPercentage}%</div>
                  </div>
                </div>

                {/* Filters */}
                <div className="filter-container">
                  <select 
                    className="filter-select"
                    value={filterTable}
                    onChange={(e) => {
                      setFilterTable(e.target.value);
                      setFilterColumn('all');
                      setCurrentPage(1);
                    }}
                  >
                    <option value="all">All Tables</option>
                    {uniqueTables.map(table => (
                      <option key={table} value={table}>{table}</option>
                    ))}
                  </select>

                  <select 
                    className="filter-select"
                    value={filterColumn}
                    onChange={(e) => {
                      setFilterColumn(e.target.value);
                      setCurrentPage(1);
                    }}
                    disabled={filterTable === 'all'}
                  >
                    <option value="all">All Columns</option>
                    {uniqueColumns.map(column => (
                      <option key={column} value={column}>{column}</option>
                    ))}
                  </select>

                  <div style={{ position: 'relative', flex: 1 }}>
                    <Search size={16} style={{ 
                      position: 'absolute', 
                      left: '12px', 
                      top: '50%', 
                      transform: 'translateY(-50%)',
                      color: '#b8c1ec'
                    }} />
                    <input
                      type="text"
                      className="search-input"
                      placeholder="Search error messages or columns..."
                      value={searchTerm}
                      onChange={(e) => {
                        setSearchTerm(e.target.value);
                        setCurrentPage(1);
                      }}
                      style={{ paddingLeft: '36px' }}
                    />
                    {searchTerm && (
                      <X 
                        size={16} 
                        style={{ 
                          position: 'absolute', 
                          right: '12px', 
                          top: '50%', 
                          transform: 'translateY(-50%)',
                          color: '#b8c1ec',
                          cursor: 'pointer'
                        }}
                        onClick={() => setSearchTerm('')}
                      />
                    )}
                  </div>
                </div>

                {/* Error Table */}
                <div ref={errorTableRef} style={{ maxHeight: '400px', overflow: 'auto' }}>
                  <table className="error-table">
                    <thead>
                      <tr>
                        <th>Row</th>
                        <th>Table</th>
                        <th>Column</th>
                        <th>Error Message</th>
                        <th>Invalid Value</th>
                        <th>Actions</th>
                      </tr>
                    </thead>
                    <tbody>
                      {paginatedErrors.map((error, index) => (
                        <tr key={index} className="error-row">
                          <td style={{ fontFamily: 'JetBrains Mono' }}>{error.generated_row}</td>
                          <td>{error.table}</td>
                          <td>{error.column}</td>
                          <td>{error.error_message}</td>
                          <td className="tooltip">
                            {String(error.invalid_value).length > 30 
                              ? `${String(error.invalid_value).substring(0, 30)}...`
                              : String(error.invalid_value)}
                            {String(error.invalid_value).length > 30 && (
                              <span className="tooltiptext">{String(error.invalid_value)}</span>
                            )}
                          </td>
                          <td>
                            <button 
                              className="btn btn-secondary"
                              onClick={() => scrollToRow(error.table, error.generated_row)}
                              style={{ padding: '4px 8px', fontSize: '12px' }}
                            >
                              <ExternalLink size={12} />
                              View Row
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>

                {/* Pagination */}
                {filteredErrorLogs.length > 0 && (
                  <div className="pagination">
                    <button 
                      className="page-btn"
                      onClick={() => setCurrentPage(prev => Math.max(1, prev - 1))}
                      disabled={currentPage === 1}
                    >
                      <ChevronLeft size={16} />
                    </button>
                    
                    <span className="page-number">
                      Page {currentPage} of {totalPages}
                    </span>
                    
                    <button 
                      className="page-btn"
                      onClick={() => setCurrentPage(prev => Math.min(totalPages, prev + 1))}
                      disabled={currentPage === totalPages}
                    >
                      <ChevronRight size={16} />
                    </button>
                    
                    <select 
                      className="filter-select"
                      value={itemsPerPage}
                      onChange={(e) => {
                        setItemsPerPage(Number(e.target.value));
                        setCurrentPage(1);
                      }}
                      style={{ marginLeft: '16px', padding: '4px 8px' }}
                    >
                      <option value="10">10 per page</option>
                      <option value="20">20 per page</option>
                      <option value="50">50 per page</option>
                      <option value="100">100 per page</option>
                    </select>
                  </div>
                )}

                {filteredErrorLogs.length === 0 && (
                  <div style={{ 
                    textAlign: 'center', 
                    padding: '40px', 
                    color: '#b8c1ec',
                    border: '1px dashed rgba(120, 119, 198, 0.3)',
                    borderRadius: '8px',
                    marginTop: '20px'
                  }}>
                    <AlertTriangle size={32} style={{ marginBottom: '16px', opacity: 0.5 }} />
                    <div style={{ fontSize: '16px', marginBottom: '8px' }}>No errors found</div>
                    <div style={{ fontSize: '14px' }}>Try changing your filter criteria</div>
                  </div>
                )}
              </>
            )}
          </div>
        )}
      </div>

      <style>{`
        @keyframes spin {
          from { transform: rotate(0deg); }
          to { transform: rotate(360deg); }
        }
      `}</style>
    </div>
  );
};

export default SyntheticDataGenerator;