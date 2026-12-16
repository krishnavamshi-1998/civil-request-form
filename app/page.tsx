'use client';

import React, { useState, useEffect, useRef } from 'react';
import { requiresMaterialPurpose } from './material-purpose';

interface DropdownItem {
  name: string;
  stock: string | number;
}

interface FormItem {
  type: 'Tools' | 'Machine' | 'Consumable' | 'Raw Material';
  itemName: string;
  quantity: string;
  materialPurpose?: string;
}

type FormMode = 'selection' | 'returnable' | 'consumable' | 'raw_materials';
type DepartmentType = 'Civil' | 'Other';

export default function TrackerPortal() {
  const [formMode, setFormMode] = useState<FormMode>('selection');

  const [formData, setFormData] = useState({
    supervisor: '',
    supervisorMobile: '',
    location: '',
    expectedReturn: '',
    issuedTo: 'Civil Dept',
    jiraTicket: '',
  });

  const [department, setDepartment] = useState<DepartmentType>('Civil');
  const [items, setItems] = useState<FormItem[]>([
    { type: 'Tools', itemName: '', quantity: '' }
  ]);

  const [supervisors, setSupervisors] = useState<string[]>([]);
  const [tools, setTools] = useState<DropdownItem[]>([]);
  const [machines, setMachines] = useState<DropdownItem[]>([]);
  
  const [conItems, setConItems] = useState<DropdownItem[]>([]);
  const [conSupervisors, setConSupervisors] = useState<string[]>([]);

  const [rawItems, setRawItems] = useState<DropdownItem[]>([]); 

  const [loading, setLoading] = useState<boolean>(true);
  const [submitting, setSubmitting] = useState<boolean>(false);
  const [message, setMessage] = useState<{ text: string; isError: boolean }>({ text: '', isError: false });

  const [supOpen, setSupOpen] = useState<boolean>(false);
  const [itemOpen, setItemOpen] = useState<{ [key: number]: boolean }>({});

  const [supSearch, setSupSearch] = useState<string>('');
  const [itemSearch, setItemSearch] = useState<{ [key: number]: string }>({});

  const supervisorRef = useRef<HTMLDivElement>(null);
  const itemsRefs = useRef<{ [key: number]: HTMLDivElement | null }>({});

  useEffect(() => {
    try {
      const savedMode = sessionStorage.getItem('civil_form_mode');
      const savedFormData = sessionStorage.getItem('civil_form_data');
      const savedDept = sessionStorage.getItem('civil_dept');
      const savedItems = sessionStorage.getItem('civil_items');
      const savedSupSearch = sessionStorage.getItem('civil_sup_search');
      const savedItemSearch = sessionStorage.getItem('civil_item_search');

      if (savedMode) setFormMode(savedMode as FormMode);
      if (savedFormData) setFormData(JSON.parse(savedFormData));
      if (savedDept) setDepartment(savedDept as DepartmentType);
      if (savedItems) setItems(JSON.parse(savedItems));
      if (savedSupSearch) setSupSearch(savedSupSearch);
      if (savedItemSearch) setItemSearch(JSON.parse(savedItemSearch));
    } catch (e) {
      console.error('Failed to restore temporary form layout memory profile:', e);
    }
  }, []);

  useEffect(() => {
    if (loading) return;
    sessionStorage.setItem('civil_form_mode', formMode);
    sessionStorage.setItem('civil_form_data', JSON.stringify(formData));
    sessionStorage.setItem('civil_dept', department);
    sessionStorage.setItem('civil_items', JSON.stringify(items));
    sessionStorage.setItem('civil_sup_search', supSearch);
    sessionStorage.setItem('civil_item_search', JSON.stringify(itemSearch));
  }, [formMode, formData, department, items, supSearch, itemSearch, loading]);

  useEffect(() => {
    async function fetchDropdownData() {
      try {
        const res = await fetch('/api/dropdowns');
        const json = await res.json();
        
        if (json.success) {
          setSupervisors(json.supervisors || []);
          setTools((json.tools || []).map((t: string | number) => ({ name: String(t), stock: 'Live' })));
          setMachines((json.machines || []).map((m: string | number) => ({ name: String(m), stock: 'Live' })));
          
          setConSupervisors(json.consumableSupervisors || []);
          setConItems((json.consumableItems || []).map((i: string | number) => ({ name: String(i), stock: 'Live' })));
          setRawItems((json.rawItems || []).map((r: string | number) => ({ name: String(r), stock: 'Live' })));
        }
      } catch (err) {
        console.error('Failed to load tracking data drop values:', err);
      } finally {
        setLoading(false);
      }
    }
    fetchDropdownData();

    const handleClickOutside = (event: MouseEvent) => {
      const target = event.target as HTMLElement;
      if (target.closest('.qty-container-block')) return;

      if (supervisorRef.current && !supervisorRef.current.contains(target)) {
        setSupOpen(false);
      }

      setItemOpen(prev => {
        const updated = { ...prev };
        let changed = false;
        Object.keys(itemsRefs.current).forEach((key) => {
          const index = Number(key);
          const rowRef = itemsRefs.current[index];
          if (updated[index] && rowRef && !rowRef.contains(target)) {
            updated[index] = false;
            changed = true;
          }
        });
        return changed ? updated : prev;
      });
    };

    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  useEffect(() => {
    setFormData(prev => ({
      ...prev,
      issuedTo: department === 'Civil' ? 'Civil Dept' : 'Other Depts',
      supervisor: '', 
      supervisorMobile: '' // Reset mobile number when department toggles
    }));
    setSupSearch('');
  }, [department]);

  const handleModeSelection = (mode: 'returnable' | 'consumable' | 'raw_materials') => {
    setFormMode(mode);
    setFormData({ supervisor: '', supervisorMobile: '', location: '', expectedReturn: '', issuedTo: 'Civil Dept', jiraTicket: '' });
    setDepartment('Civil');
    setSupSearch('');
    setItemSearch({});
    
    const defaultType = mode === 'returnable' ? 'Tools' : (mode === 'consumable' ? 'Consumable' : 'Raw Material');
    setItems([{ type: defaultType, itemName: '', quantity: '' }]);
    setMessage({ text: '', isError: false });
  };

  const clearSessionBackup = () => {
    sessionStorage.removeItem('civil_form_data');
    sessionStorage.removeItem('civil_dept');
    sessionStorage.removeItem('civil_items');
    sessionStorage.removeItem('civil_sup_search');
    sessionStorage.removeItem('civil_item_search');
    setFormData({ supervisor: '', supervisorMobile: '', location: '', expectedReturn: '', issuedTo: 'Civil Dept', jiraTicket: '' });
    setDepartment('Civil');
    setSupSearch('');
    setItemSearch({});
    const defaultType = formMode === 'returnable' ? 'Tools' : (formMode === 'consumable' ? 'Consumable' : 'Raw Material');
    setItems([{ type: defaultType, itemName: '', quantity: '' }]);
  };

  const activeSupervisorsList = (formMode === 'consumable' || formMode === 'raw_materials') ? conSupervisors : supervisors;
  
  const filteredSupervisors = activeSupervisorsList.filter(name => {
    const searchTerms = supSearch.toLowerCase().trim().split(/\s+/).filter(Boolean);
    const itemNameLower = name.toLowerCase();
    return searchTerms.every(term => itemNameLower.includes(term));
  });

  const handleAddItemRow = () => {
    const defaultType = formMode === 'returnable' ? 'Tools' : (formMode === 'consumable' ? 'Consumable' : 'Raw Material');
    setItems([...items, { type: defaultType, itemName: '', quantity: '' }]);
  };

  const handleRemoveItemRow = (index: number) => {
    if (items.length > 1) {
      setItems(items.filter((_, i) => i !== index));
      const updatedSearch = { ...itemSearch };
      const updatedOpen = { ...itemOpen };
      delete updatedSearch[index];
      delete updatedOpen[index];
      setItemSearch(updatedSearch);
      setItemOpen(updatedOpen);
      delete itemsRefs.current[index];
    }
  };

  const updateItemField = (index: number, field: keyof FormItem, value: string) => {
    const updated = [...items];
    if (field === 'type') {
      updated[index] = { ...updated[index], type: value as FormItem['type'], itemName: '', materialPurpose: '' };
      setItemSearch({ ...itemSearch, [index]: '' });
    } else if (field === 'quantity') {
      let cleanVal = String(value).replace(/[^0-9.]/g, '');
      const parts = cleanVal.split('.');
      if (parts.length > 2) {
        cleanVal = `${parts[0]}.${parts.slice(1).join('')}`;
      }
      updated[index].quantity = cleanVal;
    } else if (field === 'itemName' && value !== updated[index].itemName) {
      updated[index] = { ...updated[index], itemName: value, materialPurpose: '' };
    } else {
      updated[index] = { ...updated[index], [field]: value };
    }
    setItems(updated);
  };

  const handleStepQuantity = (index: number, direction: 'up' | 'down') => {
    const currentNum = parseFloat(items[index].quantity) || 0;
    const step = 1;
    if (direction === 'up') {
      const nextVal = Math.round((currentNum + step) * 100) / 100;
      updateItemField(index, 'quantity', String(nextVal));
    } else {
      const nextVal = Math.max(0.5, Math.round((currentNum - step) * 100) / 100);
      updateItemField(index, 'quantity', String(nextVal));
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const hasInvalidQuantity = items.some(i => !i.quantity || parseFloat(String(i.quantity)) <= 0);

    if (!formData.supervisor || !formData.issuedTo || items.some(i => !i.itemName)) {
      setMessage({ text: 'Please complete all required fields and item selections.', isError: true });
      return;
    }

    if (department === 'Other' && !formData.supervisorMobile.trim()) {
      setMessage({ text: 'Supervisor Mobile Number is required for Other Depts.', isError: true });
      return;
    }

    const missingPurposeIndex = items.findIndex(item =>
      requiresMaterialPurpose(formMode, item.itemName) && !item.materialPurpose?.trim()
    );
    if (missingPurposeIndex !== -1) {
      setMessage({ text: `Enter the purpose of material for ${items[missingPurposeIndex].itemName}.`, isError: true });
      document.getElementById(`material-purpose-${missingPurposeIndex}`)?.focus();
      return;
    }

    if (hasInvalidQuantity) {
      setMessage({ text: 'Please enter a valid quantity greater than 0.', isError: true });
      return;
    }

    if (formMode === 'raw_materials' && !formData.jiraTicket.trim()) {
      setMessage({ text: 'Jira Ticket Number is required for raw materials.', isError: true });
      return;
    }

    setSubmitting(true);
    setMessage({ text: '', isError: false });

    const formattedItems = items.map(item => ({
      ...item,
      quantity: parseFloat(String(item.quantity))
    }));

    try {
      const res = await fetch('/api/submit', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ 
          ...formData, 
          items: formattedItems,
          formClass: formMode 
        }),
      });
      const data = await res.json();

      if (data.success) {
        setMessage({ text: 'Form logs saved successfully to Google Sheets!', isError: false });
        clearSessionBackup(); 
      } else {
        setMessage({ text: `Submission Failed: ${data.error}`, isError: true });
      }
    } catch (err) {
      setMessage({ text: 'Internal transmission failure. Try again.', isError: true });
    } finally {
      setSubmitting(false);
    }
  };

  if (formMode === 'selection') {
    return (
      <main className="min-h-screen bg-gray-100 flex items-center justify-center p-4">
        <div className="max-w-md w-full bg-white rounded-lg shadow-md p-8 text-center space-y-6 border border-gray-200">
          <div>
            <h1 className="text-2xl font-bold text-gray-800">Civil Tracker Request Portal</h1>
            <p className="text-gray-500 text-sm mt-1">Please select the type of items you wish to issue</p>
          </div>
          <div className="flex flex-col gap-3">
            <button
              onClick={() => handleModeSelection('returnable')}
              className="w-full bg-blue-600 hover:bg-blue-700 text-white font-semibold py-4 px-4 rounded-md transition-all text-sm shadow-sm"
            >
              🔄 Returnables Form (Tools / Machines)
            </button>
            <button
              onClick={() => handleModeSelection('consumable')}
              className="w-full bg-emerald-600 hover:bg-emerald-700 text-white font-semibold py-4 px-4 rounded-md transition-all text-sm shadow-sm"
            >
              📦 Consumables Form (Materials)
            </button>
            <button
              onClick={() => handleModeSelection('raw_materials')}
              className="w-full bg-amber-600 hover:bg-amber-700 text-white font-semibold py-4 px-4 rounded-md transition-all text-sm shadow-sm"
            >
              🪵 Raw Materials Form
            </button>
          </div>
        </div>
      </main>
    );
  }

  const getFormTitle = () => {
    if (formMode === 'consumable') return 'Consumables';
    if (formMode === 'raw_materials') return 'Raw Materials';
    return 'Returnables';
  };

  return (
    <main className="min-h-screen bg-gray-100 py-10 px-4 sm:px-6 lg:px-8">
      <div className="max-w-3xl mx-auto bg-white rounded-lg shadow-md p-6 sm:p-8 relative pt-14 sm:pt-16">
        
        <button
          type="button"
          onClick={() => {
            setFormMode('selection');
            sessionStorage.setItem('civil_form_mode', 'selection');
          }}
          className="absolute left-6 top-5 text-xs font-semibold text-gray-600 hover:text-blue-600 bg-gray-100 hover:bg-gray-200 px-3 py-1.5 rounded transition-all shadow-sm border border-gray-200"
        >
          ⬅️ Back to Main Menu
        </button>

        <h1 className="text-xl sm:text-2xl font-bold text-gray-800 mb-6 text-center border-b pb-4">
          Civil {getFormTitle()} Request Form
        </h1>

        <form onSubmit={handleSubmit} className="space-y-6">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
            
            {/* Issued To Department Toggle */}
            <div className="flex flex-col col-span-1 sm:col-span-2 bg-gray-50 p-4 rounded-md border border-gray-200">
              <label className="block text-sm font-medium text-gray-700 mb-2">Issued To</label>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => setDepartment('Civil')}
                  className={`flex-1 py-2 px-4 rounded-md text-sm font-semibold transition-all duration-150 ${
                    department === 'Civil' ? 'bg-blue-600 text-white shadow-sm' : 'bg-white text-gray-700 border border-gray-300 hover:bg-gray-100'
                  }`}
                >
                  Civil Dept
                </button>
                <button
                  type="button"
                  onClick={() => setDepartment('Other')}
                  className={`flex-1 py-2 px-4 rounded-md text-sm font-semibold transition-all duration-150 ${
                    department === 'Other' ? 'bg-blue-600 text-white shadow-sm' : 'bg-white text-gray-700 border border-gray-300 hover:bg-gray-100'
                  }`}
                >
                  Other Depts
                </button>
              </div>
            </div>

            {/* Dynamic Supervisor Name Field */}
            <div className={`flex flex-col space-y-1 relative ${department === 'Other' ? 'col-span-1 sm:col-span-1' : 'col-span-1 sm:col-span-2'}`} ref={supervisorRef}>
              <div className="flex justify-between items-center">
                <label className="text-sm font-medium text-gray-700">Supervisor Name</label>
                {loading && department === 'Civil' && (
                  <span className="text-xs text-blue-500 animate-pulse">Syncing catalog...</span>
                )}
              </div>

              {department === 'Civil' ? (
                /* Searchable Dropdown for Civil Dept */
                <div className="relative">
                  <input
                    type="text"
                    required
                    placeholder={loading ? "Loading lists..." : "🔍 Search & select supervisor..."}
                    className="w-full bg-gray-50 border border-gray-300 rounded-md p-2 text-sm text-gray-800 focus:ring-1 focus:ring-blue-500 outline-none"
                    value={supSearch}
                    onFocus={() => !loading && setSupOpen(true)}
                    onChange={(e) => {
                      setSupSearch(e.target.value);
                      setSupOpen(true);
                      if (formData.supervisor) setFormData({ ...formData, supervisor: '' });
                    }}
                  />
                  {supOpen && (
                    <div className="absolute z-50 w-full mt-1 bg-white border border-gray-300 rounded-md max-h-60 overflow-y-auto shadow-lg">
                      {filteredSupervisors.length === 0 ? (
                        <div className="p-2 text-sm text-gray-500">No supervisors found</div>
                      ) : (
                        <div className="divide-y divide-gray-100">
                          {filteredSupervisors.map((name, i) => (
                            <div
                              key={i}
                              className="p-2 text-sm text-gray-800 hover:bg-blue-500 hover:text-white cursor-pointer transition-colors"
                              onClick={() => {
                                setFormData({ ...formData, supervisor: name });
                                setSupSearch(name);
                                setSupOpen(false);
                              }}
                            >
                              {name}
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  )}
                </div>
              ) : (
                /* Text Input Field for Other Depts */
                <input
                  type="text"
                  required
                  placeholder="Type supervisor name..."
                  className="w-full bg-gray-50 border border-gray-300 rounded-md p-2 text-sm text-gray-800 focus:ring-1 focus:ring-blue-500 outline-none"
                  value={formData.supervisor}
                  onChange={(e) => setFormData({ ...formData, supervisor: e.target.value })}
                />
              )}
            </div>

            {/* Supervisor Mobile Number (Shown ONLY when Issued To = Other Depts) */}
            {department === 'Other' && (
              <div className="flex flex-col space-y-1 col-span-1 sm:col-span-1">
                <label className="text-sm font-medium text-gray-700">Supervisor Mobile Number</label>
                <input
                  type="tel"
                  required
                  placeholder="e.g. +91 9876543210"
                  className="w-full bg-gray-50 border border-gray-300 rounded-md p-2 text-sm text-gray-800 focus:ring-1 focus:ring-blue-500 outline-none"
                  value={formData.supervisorMobile}
                  onChange={(e) => setFormData({ ...formData, supervisorMobile: e.target.value })}
                />
              </div>
            )}

            {formMode === 'raw_materials' && (
              <div className="flex flex-col space-y-1 col-span-1 sm:col-span-2">
                <label className="text-sm font-medium text-gray-700">Jira Ticket No.</label>
                <input
                  type="text"
                  required
                  placeholder="e.g. CIV-1234"
                  className="w-full bg-gray-50 border border-gray-300 rounded-md p-2 text-sm text-gray-800 focus:ring-1 focus:ring-blue-500 outline-none"
                  value={formData.jiraTicket}
                  onChange={(e) => setFormData({ ...formData, jiraTicket: e.target.value })}
                />
              </div>
            )}

            <div className="flex flex-col space-y-1 col-span-1 sm:col-span-2">
              <label className="text-sm font-medium text-gray-700">Location / Site</label>
              <input
                type="text"
                required
                className="w-full bg-gray-50 border border-gray-300 rounded-md p-2 text-sm text-gray-800 focus:ring-1 focus:ring-blue-500 outline-none"
                value={formData.location}
                onChange={(e) => setFormData({ ...formData, location: e.target.value })}
              />
            </div>

            <div className="flex flex-col space-y-1 col-span-1 sm:col-span-2">
              <label className="text-sm font-medium text-gray-700">
                Expected Return Date {(formMode === 'consumable' || formMode === 'raw_materials') ? '(Optional)' : ''}
              </label>
              <input
                type="date"
                required={formMode === 'returnable'} 
                className="w-full bg-gray-50 border border-gray-300 rounded-md p-2 text-sm text-gray-800 focus:ring-1 focus:ring-blue-500 outline-none"
                value={formData.expectedReturn}
                onChange={(e) => setFormData({ ...formData, expectedReturn: e.target.value })}
              />
            </div>
          </div>

          <hr className="border-gray-200" />

          <div>
            <h2 className="text-lg font-semibold text-gray-700 mb-3">Requested Items Checklist</h2>
            {loading ? (
              <div className="text-center text-sm text-gray-500 p-4">Loading active inventory dropdowns...</div>
            ) : (
              <div className="space-y-4">
                {items.map((item, index) => {
                  let masterList = conItems;
                  if (formMode === 'returnable') {
                    masterList = item.type === 'Tools' ? tools : machines;
                  } else if (formMode === 'raw_materials') {
                    masterList = rawItems;
                  }

                  const currentSearch = item.itemName || itemSearch[index] || '';
                  const isOpen = itemOpen[index] || false;
                  const showPurpose = requiresMaterialPurpose(formMode, item.itemName);
                  
                  const filteredItems = masterList.filter(availItem => {
                    const searchTerms = currentSearch.toLowerCase().trim().split(/\s+/).filter(Boolean);
                    const itemNameLower = availItem.name.toLowerCase();
                    return searchTerms.every(term => itemNameLower.includes(term));
                  });
                  
                  return (
                    <div key={index} className="flex flex-col sm:flex-row gap-4 items-end bg-gray-50 p-4 rounded-md border border-gray-200 relative">
                      
                      {formMode === 'returnable' && (
                        <div className="w-full sm:w-1/4 flex flex-col space-y-1">
                          <label className="text-xs font-medium text-gray-600">Category</label>
                          <select
                            className="w-full bg-white border border-gray-300 rounded-md p-2 text-sm text-gray-800 outline-none focus:ring-1 focus:ring-blue-500"
                            value={item.type}
                            onChange={(e) => updateItemField(index, 'type', e.target.value as FormItem['type'])}
                          >
                            <option value="Tools" className="text-gray-800">Tools</option>
                            <option value="Machine" className="text-gray-800">Machine</option>
                          </select>
                        </div>
                      )}

                      <div className={`w-full min-w-0 flex flex-col space-y-1 relative ${showPurpose ? 'sm:flex-1' : formMode === 'returnable' ? 'sm:w-2/4' : 'sm:w-3/4'}`} ref={(el) => { itemsRefs.current[index] = el; }}>
                        <label className="text-xs font-medium text-gray-600">Item Selection</label>
                        <div className="relative">
                          <input
                            type="text"
                            required
                            placeholder={loading ? "Loading catalog parameters..." : "🔍 Search item designations..."}
                            className="w-full bg-white border border-gray-300 rounded-md p-2 text-sm text-gray-800 focus:ring-1 focus:ring-blue-500 outline-none"
                            value={currentSearch}
                            onFocus={() => !loading && setItemOpen({ ...itemOpen, [index]: true })}
                            onChange={(e) => {
                              setItemSearch({ ...itemSearch, [index]: e.target.value });
                              setItemOpen({ ...itemOpen, [index]: true });
                              if (item.itemName) updateItemField(index, 'itemName', '');
                            }}
                          />
                          {isOpen && (
                            <div className="absolute z-50 w-full mt-1 bg-white border border-gray-300 rounded-md max-h-60 overflow-y-auto shadow-lg">
                              {filteredItems.length === 0 ? (
                                <div className="p-2 text-sm text-gray-500">No matches found</div>
                              ) : (
                                <div className="divide-y divide-gray-100">
                                  {filteredItems.map((availItem, i) => (
                                    <div
                                      key={i}
                                      className="p-2 text-sm text-gray-800 hover:bg-blue-500 hover:text-white cursor-pointer transition-colors"
                                      onClick={() => {
                                        updateItemField(index, 'itemName', availItem.name);
                                        setItemSearch({ ...itemSearch, [index]: availItem.name });
                                        setItemOpen({ ...itemOpen, [index]: false });
                                      }}
                                    >
                                      {availItem.name}
                                    </div>
                                  ))}
                                </div>
                              )}
                            </div>
                          )}
                        </div>
                      </div>

                      {showPurpose && (
                        <div className="w-full min-w-0 flex flex-col space-y-1 sm:flex-1">
                          <label htmlFor={`material-purpose-${index}`} className="text-xs font-medium text-gray-600">Purpose of Material</label>
                          <input
                            id={`material-purpose-${index}`}
                            type="text"
                            required
                            placeholder="e.g. Vehicle, Tractor, Machine"
                            className="w-full bg-white border border-gray-300 rounded-md p-2 text-sm text-gray-800 focus:ring-1 focus:ring-blue-500 outline-none"
                            value={item.materialPurpose ?? ''}
                            onChange={(e) => updateItemField(index, 'materialPurpose', e.target.value)}
                          />
                        </div>
                      )}

                      <div className="w-full sm:w-1/4 flex flex-col space-y-1">
                        <label className="text-xs font-medium text-gray-600">Quantity</label>
                        <div className="qty-container-block flex items-center bg-white border border-gray-300 rounded-md h-[38px] overflow-hidden shadow-sm">
                          <button type="button" className="px-3 h-full bg-gray-100 hover:bg-gray-200 text-gray-800 font-bold" onClick={() => handleStepQuantity(index, 'down')}>-</button>
                          <input 
                            type="text" 
                            inputMode="decimal"
                            placeholder="0.0"
                            className="w-full text-center text-sm font-semibold text-gray-800 outline-none bg-transparent px-1" 
                            value={item.quantity} 
                            onChange={(e) => updateItemField(index, 'quantity', e.target.value)} 
                          />
                          <button type="button" className="px-3 h-full bg-gray-100 hover:bg-gray-200 text-gray-800 font-bold" onClick={() => handleStepQuantity(index, 'up')}>+</button>
                        </div>
                      </div>

                      {items.length > 1 && (
                        <button type="button" onClick={() => handleRemoveItemRow(index)} className="text-red-500 border border-red-200 bg-white rounded-md px-3 py-2 h-[38px]">Remove</button>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
            <button type="button" onClick={handleAddItemRow} className="mt-3 text-sm text-blue-600 font-medium">+ Add Another Item Line</button>
          </div>

          {message.text && (
            <div className={`p-3 rounded-md text-sm font-medium ${message.isError ? 'bg-red-50 text-red-700' : 'bg-green-50 text-green-700'}`}>{message.text}</div>
          )}

          <button 
            type="submit" 
            disabled={submitting} 
            className={`w-full text-white font-semibold py-3 px-4 rounded-md text-sm transition-colors ${
              formMode === 'consumable' 
                ? 'bg-emerald-600 hover:bg-emerald-700 disabled:bg-emerald-400' 
                : formMode === 'raw_materials' 
                ? 'bg-amber-600 hover:bg-amber-700 disabled:bg-amber-400' 
                : 'bg-blue-600 hover:bg-blue-700 disabled:bg-blue-400'
            }`}
          >
            {submitting ? 'Saving Logs...' : 'Submit Request Form'}
          </button>
        </form>
      </div>
    </main>
  );
}
