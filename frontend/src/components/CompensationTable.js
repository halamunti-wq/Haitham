import React, { useState, useEffect, useCallback } from "react";
import axios from "axios";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "./ui/card";
import { Button } from "./ui/button";
import { Input } from "./ui/input";
import { Textarea } from "./ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "./ui/select";
import { Badge } from "./ui/badge";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogFooter } from "./ui/dialog";
import { Label } from "./ui/label";
import { Checkbox } from "./ui/checkbox";
import { 
  Loader2, Calculator, RefreshCw, Plus, Minus, History, 
  Trash2, ChevronDown, ChevronUp, Calendar, CalendarDays
} from "lucide-react";
import { toast } from "sonner";

const BACKEND_URL = process.env.REACT_APP_BACKEND_URL || "";
const API = `${BACKEND_URL}/api`;

const MONTH_NAMES = [
  "January", "February", "March", "April", "May", "June",
  "July", "August", "September", "October", "November", "December"
];

export default function CompensationTable({ user, token, onRosterRefresh }) {
  const [selectedYear, setSelectedYear] = useState(new Date().getFullYear());
  const [availableYears, setAvailableYears] = useState([]);
  const [balances, setBalances] = useState([]);
  const [totals, setTotals] = useState({});
  const [workerData, setWorkerData] = useState(null);
  const [loading, setLoading] = useState(false);
  const [loadingYears, setLoadingYears] = useState(false);
  
  // Add entry dialog state
  const [addDialog, setAddDialog] = useState(false);
  const [addUserId, setAddUserId] = useState(null);
  const [addUserName, setAddUserName] = useState("");
  const [addDays, setAddDays] = useState("");
  const [addNote, setAddNote] = useState("");
  const [submittingAdd, setSubmittingAdd] = useState(false);
  
  // Deduct dialog state
  const [deductDialog, setDeductDialog] = useState(false);
  const [deductUserId, setDeductUserId] = useState(null);
  const [deductUserName, setDeductUserName] = useState("");
  const [deductMonth, setDeductMonth] = useState(new Date().getMonth() + 1);
  const [deductDates, setDeductDates] = useState([]);
  const [selectedDates, setSelectedDates] = useState([]);
  const [deductNote, setDeductNote] = useState("");
  const [loadingDates, setLoadingDates] = useState(false);
  const [submittingDeduct, setSubmittingDeduct] = useState(false);
  
  // History expanded state per user
  const [expandedHistory, setExpandedHistory] = useState({});
  
  const isAdmin = user.role === "admin";
  
  const config = {
    headers: { Authorization: `Bearer ${token}` }
  };
  
  // Admin years (from 2020 to current year + 2 for future planning)
  const currentYear = new Date().getFullYear();
  const adminYears = Array.from({ length: currentYear - 2020 + 3 }, (_, i) => 2020 + i).reverse();
  
  // Fetch available years for worker
  const fetchWorkerYears = useCallback(async () => {
    if (isAdmin) return;
    
    setLoadingYears(true);
    try {
      const response = await axios.get(`${API}/compensation/me/years`, config);
      const years = response.data.years || [];
      setAvailableYears(years);
      
      if (years.length > 0) {
        if (years.includes(currentYear)) {
          setSelectedYear(currentYear);
        } else {
          setSelectedYear(years[0]);
        }
      }
    } catch (error) {
      console.error("Error fetching worker years:", error);
      toast.error("Failed to load available years");
    } finally {
      setLoadingYears(false);
    }
  }, [token, isAdmin, currentYear]);
  
  // Fetch compensation data
  const fetchCompensation = useCallback(async () => {
    setLoading(true);
    try {
      if (isAdmin) {
        const response = await axios.get(
          `${API}/compensation?year=${selectedYear}`,
          config
        );
        setBalances(response.data.balances || []);
        setTotals(response.data.totals || {});
        setWorkerData(null);
      } else {
        const response = await axios.get(
          `${API}/compensation/me?year=${selectedYear}`,
          config
        );
        setWorkerData(response.data);
        setBalances([]);
        setTotals({});
      }
    } catch (error) {
      console.error("Error fetching compensation:", error);
      let errorMsg = "Failed to load compensation data";
      if (error.response?.data?.detail) {
        errorMsg = String(error.response.data.detail);
      }
      toast.error(errorMsg);
      setWorkerData(null);
      setBalances([]);
    } finally {
      setLoading(false);
    }
  }, [selectedYear, token, isAdmin]);
  
  useEffect(() => {
    if (!isAdmin) {
      fetchWorkerYears();
    }
  }, [fetchWorkerYears, isAdmin]);
  
  useEffect(() => {
    if (isAdmin || availableYears.length > 0) {
      fetchCompensation();
    }
  }, [fetchCompensation, isAdmin, availableYears]);
  
  // Open Add dialog
  const openAddDialog = (userId, userName) => {
    setAddUserId(userId);
    setAddUserName(userName);
    setAddDays("");
    setAddNote("");
    setAddDialog(true);
  };
  
  // Submit Add entry
  const handleSubmitAdd = async () => {
    if (!addDays || parseInt(addDays) <= 0) {
      toast.error("Days must be greater than 0");
      return;
    }
    if (!addNote.trim()) {
      toast.error("Note is required");
      return;
    }
    
    setSubmittingAdd(true);
    try {
      await axios.post(`${API}/compensation/entry`, {
        user_id: addUserId,
        year: selectedYear,
        type: "ADD",
        days: parseInt(addDays),
        note: addNote.trim()
      }, config);
      
      toast.success(`Added ${addDays} days for ${addUserName}`);
      setAddDialog(false);
      fetchCompensation();
    } catch (error) {
      console.error("Error creating add entry:", error);
      let errorMsg = "Failed to add days";
      if (error.response?.data?.detail) {
        errorMsg = String(error.response.data.detail);
      }
      toast.error(errorMsg);
    } finally {
      setSubmittingAdd(false);
    }
  };
  
  // Open Deduct dialog
  const openDeductDialog = (userId, userName) => {
    setDeductUserId(userId);
    setDeductUserName(userName);
    setDeductMonth(new Date().getMonth() + 1);
    setDeductDates([]);
    setSelectedDates([]);
    setDeductNote("");
    setDeductDialog(true);
  };
  
  // Fetch roster dates for deduct picker
  const fetchDeductDates = useCallback(async () => {
    if (!deductDialog || !deductUserId) return;
    
    setLoadingDates(true);
    try {
      const response = await axios.get(
        `${API}/roster-grid/dates?year=${selectedYear}&month=${deductMonth}&user_id=${deductUserId}`,
        config
      );
      setDeductDates(response.data.dates || []);
      setSelectedDates([]);
    } catch (error) {
      console.error("Error fetching dates:", error);
      toast.error("Failed to load roster dates");
      setDeductDates([]);
    } finally {
      setLoadingDates(false);
    }
  }, [deductDialog, deductUserId, selectedYear, deductMonth, token]);
  
  useEffect(() => {
    fetchDeductDates();
  }, [fetchDeductDates]);
  
  // Toggle date selection
  const toggleDateSelection = (dateStr) => {
    setSelectedDates(prev => {
      if (prev.includes(dateStr)) {
        return prev.filter(d => d !== dateStr);
      } else {
        return [...prev, dateStr];
      }
    });
  };
  
  // Submit Deduct with dates
  const handleSubmitDeduct = async () => {
    if (selectedDates.length === 0) {
      toast.error("Select at least one date");
      return;
    }
    if (!deductNote.trim()) {
      toast.error("Note is required");
      return;
    }
    
    setSubmittingDeduct(true);
    try {
      await axios.post(`${API}/compensation/deduct-with-dates`, {
        user_id: deductUserId,
        year: selectedYear,
        dates: selectedDates,
        note: deductNote.trim()
      }, config);
      
      toast.success(`Deducted ${selectedDates.length} days for ${deductUserName}`);
      setDeductDialog(false);
      fetchCompensation();
      
      // Trigger roster refresh if callback provided
      if (onRosterRefresh) {
        onRosterRefresh();
      }
    } catch (error) {
      console.error("Error creating deduct entry:", error);
      let errorMsg = "Failed to deduct days";
      if (error.response?.data?.detail) {
        errorMsg = String(error.response.data.detail);
      }
      toast.error(errorMsg);
    } finally {
      setSubmittingDeduct(false);
    }
  };
  
  // Delete entry
  const handleDeleteEntry = async (entryId, entryType, days, userName) => {
    if (!confirm(`Delete ${entryType} ${days} days entry? (Roster cells will NOT be reverted)`)) return;
    
    try {
      await axios.delete(`${API}/compensation/entry/${entryId}`, config);
      toast.success(`Deleted ${entryType} ${days} days entry for ${userName}`);
      fetchCompensation();
    } catch (error) {
      console.error("Error deleting entry:", error);
      let errorMsg = "Failed to delete entry";
      if (error.response?.data?.detail) {
        errorMsg = String(error.response.data.detail);
      }
      toast.error(errorMsg);
    }
  };
  
  // Toggle history expansion
  const toggleHistory = (userId) => {
    setExpandedHistory(prev => ({
      ...prev,
      [userId]: !prev[userId]
    }));
  };
  
  // Format date
  const formatDate = (dateString) => {
    if (!dateString) return "N/A";
    const date = new Date(dateString);
    return date.toLocaleDateString() + " " + date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  };

  // Render entries list
  const renderEntriesList = (entries, userName, canDelete = true) => {
    if (!entries || entries.length === 0) {
      return <div className="text-sm text-muted-foreground p-2">No entries</div>;
    }
    
    return (
      <div className="space-y-2 max-h-64 overflow-y-auto">
        {entries.map((entry, idx) => (
          <div 
            key={entry.id || idx}
            className={`flex items-center justify-between p-2 rounded text-sm ${
              entry.type === "ADD" ? "bg-green-50 border border-green-200" : "bg-orange-50 border border-orange-200"
            }`}
          >
            <div className="flex-1">
              <div className="flex items-center gap-2 flex-wrap">
                <Badge 
                  variant="secondary"
                  className={entry.type === "ADD" ? "bg-green-200 text-green-800" : "bg-orange-200 text-orange-800"}
                >
                  {entry.type === "ADD" ? "+" : "-"}{entry.days} days
                </Badge>
                <span className="text-muted-foreground">•</span>
                <span className="text-xs text-muted-foreground flex items-center gap-1">
                  <Calendar className="w-3 h-3" />
                  {formatDate(entry.created_at)}
                </span>
                {entry.linked_dates && entry.linked_dates.length > 0 && (
                  <Badge variant="outline" className="text-xs">
                    <CalendarDays className="w-3 h-3 mr-1" />
                    {entry.linked_dates.length} dates
                  </Badge>
                )}
              </div>
              <div className="mt-1 text-muted-foreground">
                {entry.note}
              </div>
              {entry.linked_dates && entry.linked_dates.length > 0 && (
                <div className="mt-1 text-xs text-muted-foreground">
                  Dates: {entry.linked_dates.join(", ")}
                </div>
              )}
              <div className="text-xs text-muted-foreground mt-1">
                By: {entry.created_by_name || "System"}
              </div>
            </div>
            {isAdmin && canDelete && (
              <Button
                variant="ghost"
                size="sm"
                onClick={() => handleDeleteEntry(entry.id, entry.type, entry.days, userName)}
                className="text-destructive hover:text-destructive h-7 px-2"
                data-testid={`delete-entry-${entry.id}`}
              >
                <Trash2 className="w-3 h-3" />
              </Button>
            )}
          </div>
        ))}
      </div>
    );
  };

  // Worker view
  if (!isAdmin) {
    return (
      <Card className="mt-6" data-testid="compensation-table">
        <CardHeader>
          <div className="flex items-center justify-between flex-wrap gap-4">
            <div>
              <CardTitle className="flex items-center gap-2">
                <Calculator className="w-5 h-5" />
                My Compensation Balance
              </CardTitle>
              <CardDescription>
                Your annual compensation days for {selectedYear}
              </CardDescription>
            </div>
            
            <div className="flex items-center gap-2">
              <Select 
                value={String(selectedYear)} 
                onValueChange={(v) => setSelectedYear(parseInt(v))}
                disabled={loadingYears || availableYears.length === 0}
              >
                <SelectTrigger className="w-[120px]" data-testid="comp-year-selector">
                  <SelectValue placeholder="Year" />
                </SelectTrigger>
                <SelectContent>
                  {availableYears.map(year => (
                    <SelectItem key={year} value={String(year)}>
                      {year}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              
              <Button
                variant="outline"
                size="sm"
                onClick={fetchCompensation}
                disabled={loading}
                data-testid="comp-refresh-btn"
              >
                <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
              </Button>
            </div>
          </div>
        </CardHeader>
        
        <CardContent>
          {loading || loadingYears ? (
            <div className="flex items-center justify-center py-8">
              <Loader2 className="w-6 h-6 animate-spin mr-2" />
              <span>Loading compensation data...</span>
            </div>
          ) : !workerData ? (
            <div className="text-center py-8 text-muted-foreground">
              No compensation data found for {selectedYear}
            </div>
          ) : (
            <div className="space-y-6">
              <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-4">
                <div className="bg-gray-50 p-4 rounded-lg text-center">
                  <div className="text-sm text-muted-foreground">Opening</div>
                  <div className="text-2xl font-bold">{workerData.opening_total}</div>
                  <div className="text-xs text-muted-foreground">
                    Base 20 + Carry {workerData.carry_in}
                  </div>
                </div>
                <div className="bg-green-50 p-4 rounded-lg text-center">
                  <div className="text-sm text-green-600">Added</div>
                  <div className="text-2xl font-bold text-green-700">+{workerData.added_total}</div>
                </div>
                <div className="bg-orange-50 p-4 rounded-lg text-center">
                  <div className="text-sm text-orange-600">Deducted</div>
                  <div className="text-2xl font-bold text-orange-700">-{workerData.deducted_total}</div>
                </div>
                <div className="bg-blue-50 p-4 rounded-lg text-center">
                  <div className="text-sm text-blue-600">Used (C)</div>
                  <div className="text-2xl font-bold text-blue-700">{workerData.used_total}</div>
                </div>
                <div className={`p-4 rounded-lg text-center ${workerData.remaining >= 0 ? 'bg-purple-50' : 'bg-red-50'}`}>
                  <div className={`text-sm ${workerData.remaining >= 0 ? 'text-purple-600' : 'text-red-600'}`}>Remaining</div>
                  <div className={`text-2xl font-bold ${workerData.remaining >= 0 ? 'text-purple-700' : 'text-red-700'}`}>
                    {workerData.remaining}
                  </div>
                </div>
              </div>
              
              <div>
                <h3 className="text-lg font-medium mb-3 flex items-center gap-2">
                  <History className="w-5 h-5" />
                  Entry History ({workerData.entries?.length || 0} entries)
                </h3>
                {renderEntriesList(workerData.entries, workerData.user_name, false)}
              </div>
            </div>
          )}
        </CardContent>
      </Card>
    );
  }

  // Admin view
  return (
    <>
      <Card className="mt-6" data-testid="compensation-table">
        <CardHeader>
          <div className="flex items-center justify-between flex-wrap gap-4">
            <div>
              <CardTitle className="flex items-center gap-2">
                <Calculator className="w-5 h-5" />
                Annual Compensation Balance
              </CardTitle>
              <CardDescription>
                Track compensation days per user for {selectedYear}. Opening = 20 + carry-in from previous year.
              </CardDescription>
            </div>
            
            <div className="flex items-center gap-2">
              <Select 
                value={String(selectedYear)} 
                onValueChange={(v) => setSelectedYear(parseInt(v))}
              >
                <SelectTrigger className="w-[120px]" data-testid="comp-year-selector">
                  <SelectValue placeholder="Year" />
                </SelectTrigger>
                <SelectContent>
                  {adminYears.map(year => (
                    <SelectItem key={year} value={String(year)}>
                      {year}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              
              <Button
                variant="outline"
                size="sm"
                onClick={fetchCompensation}
                disabled={loading}
                data-testid="comp-refresh-btn"
              >
                <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
              </Button>
            </div>
          </div>
        </CardHeader>
        
        <CardContent>
          {loading ? (
            <div className="flex items-center justify-center py-8">
              <Loader2 className="w-6 h-6 animate-spin mr-2" />
              <span>Loading compensation data...</span>
            </div>
          ) : balances.length === 0 ? (
            <div className="text-center py-8 text-muted-foreground">
              No compensation data found for {selectedYear}
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full border-collapse text-sm">
                <thead>
                  <tr className="bg-muted/50">
                    <th className="border p-2 text-left font-medium">Employee</th>
                    <th className="border p-2 text-center font-medium w-24">Opening</th>
                    <th className="border p-2 text-center font-medium w-20">
                      <span className="text-green-600">Added</span>
                    </th>
                    <th className="border p-2 text-center font-medium w-20">
                      <span className="text-orange-600">Deducted</span>
                    </th>
                    <th className="border p-2 text-center font-medium w-20">
                      <span className="text-blue-600">Used (C)</span>
                    </th>
                    <th className="border p-2 text-center font-medium w-24">
                      <span className="text-purple-600">Remaining</span>
                    </th>
                    <th className="border p-2 text-center font-medium w-44">Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {balances.map(balance => {
                    const isExpanded = expandedHistory[balance.user_id];
                    const hasEntries = balance.entries && balance.entries.length > 0;
                    
                    return (
                      <React.Fragment key={balance.user_id}>
                        <tr className="hover:bg-muted/30">
                          <td className="border p-2 font-medium">
                            {balance.user_name}
                            <div className="text-xs text-muted-foreground">
                              Base: 20 + Carry: {balance.carry_in}
                            </div>
                          </td>
                          <td className="border p-2 text-center">
                            <Badge variant="outline" className="bg-gray-100">
                              {balance.opening_total}
                            </Badge>
                          </td>
                          <td className="border p-2 text-center">
                            <Badge variant="secondary" className="bg-green-100 text-green-700">
                              +{balance.added_total}
                            </Badge>
                          </td>
                          <td className="border p-2 text-center">
                            <Badge variant="secondary" className="bg-orange-100 text-orange-700">
                              -{balance.deducted_total}
                            </Badge>
                          </td>
                          <td className="border p-2 text-center">
                            <Badge variant="secondary" className="bg-blue-100 text-blue-700">
                              {balance.used_total}
                            </Badge>
                          </td>
                          <td className="border p-2 text-center">
                            <Badge 
                              variant={balance.remaining >= 0 ? "default" : "destructive"}
                              className={balance.remaining >= 0 ? "bg-purple-100 text-purple-700" : ""}
                            >
                              {balance.remaining}
                            </Badge>
                          </td>
                          <td className="border p-1 text-center">
                            <div className="flex items-center justify-center gap-1 flex-wrap">
                              <Button
                                variant="outline"
                                size="sm"
                                onClick={() => openAddDialog(balance.user_id, balance.user_name)}
                                className="text-green-600 hover:text-green-700 h-7 px-2"
                                data-testid={`add-days-${balance.user_id}`}
                              >
                                <Plus className="w-3 h-3 mr-1" />
                                Add
                              </Button>
                              <Button
                                variant="outline"
                                size="sm"
                                onClick={() => openDeductDialog(balance.user_id, balance.user_name)}
                                className="text-orange-600 hover:text-orange-700 h-7 px-2"
                                data-testid={`deduct-days-${balance.user_id}`}
                              >
                                <Minus className="w-3 h-3 mr-1" />
                                Deduct
                              </Button>
                              <Button
                                variant="ghost"
                                size="sm"
                                onClick={() => toggleHistory(balance.user_id)}
                                className={`h-7 px-2 ${hasEntries ? '' : 'text-muted-foreground'}`}
                                disabled={!hasEntries}
                                data-testid={`history-${balance.user_id}`}
                              >
                                <History className="w-3 h-3 mr-1" />
                                {balance.entries?.length || 0}
                                {isExpanded ? <ChevronUp className="w-3 h-3 ml-1" /> : <ChevronDown className="w-3 h-3 ml-1" />}
                              </Button>
                            </div>
                          </td>
                        </tr>
                        
                        {isExpanded && hasEntries && (
                          <tr>
                            <td colSpan={7} className="border p-0 bg-muted/20">
                              <div className="p-3">
                                <div className="text-sm font-medium mb-2 flex items-center gap-2">
                                  <History className="w-4 h-4" />
                                  Entry History for {balance.user_name}
                                </div>
                                {renderEntriesList(balance.entries, balance.user_name, true)}
                              </div>
                            </td>
                          </tr>
                        )}
                      </React.Fragment>
                    );
                  })}
                </tbody>
                <tfoot>
                  <tr className="bg-muted font-medium">
                    <td className="border p-2">Totals ({balances.length} users)</td>
                    <td className="border p-2 text-center">
                      <Badge variant="outline" className="bg-gray-100">
                        {totals.total_opening || 0}
                      </Badge>
                    </td>
                    <td className="border p-2 text-center">
                      <Badge variant="secondary" className="bg-green-100 text-green-700">
                        +{totals.total_added || 0}
                      </Badge>
                    </td>
                    <td className="border p-2 text-center">
                      <Badge variant="secondary" className="bg-orange-100 text-orange-700">
                        -{totals.total_deducted || 0}
                      </Badge>
                    </td>
                    <td className="border p-2 text-center">
                      <Badge variant="secondary" className="bg-blue-100 text-blue-700">
                        {totals.total_used || 0}
                      </Badge>
                    </td>
                    <td className="border p-2 text-center">
                      <Badge 
                        variant={(totals.total_remaining || 0) >= 0 ? "default" : "destructive"}
                        className={(totals.total_remaining || 0) >= 0 ? "bg-purple-100 text-purple-700" : ""}
                      >
                        {totals.total_remaining || 0}
                      </Badge>
                    </td>
                    <td className="border p-2"></td>
                  </tr>
                </tfoot>
              </table>
            </div>
          )}
        </CardContent>
      </Card>
      
      {/* Add Days Dialog */}
      <Dialog open={addDialog} onOpenChange={setAddDialog}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <Plus className="w-5 h-5 text-green-600" />
              Add Compensation Days
            </DialogTitle>
            <DialogDescription>
              Add compensation days to {addUserName}&apos;s balance for {selectedYear}.
            </DialogDescription>
          </DialogHeader>
          
          <div className="space-y-4 py-4">
            <div className="space-y-2">
              <Label htmlFor="add-days">Number of Days *</Label>
              <Input
                id="add-days"
                type="number"
                min="1"
                value={addDays}
                onChange={(e) => setAddDays(e.target.value)}
                placeholder="Enter days"
                data-testid="add-days-input"
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="add-note">Note * (required)</Label>
              <Textarea
                id="add-note"
                value={addNote}
                onChange={(e) => setAddNote(e.target.value)}
                placeholder="Enter reason for this entry..."
                rows={3}
                data-testid="add-note-input"
              />
            </div>
          </div>
          
          <DialogFooter>
            <Button variant="outline" onClick={() => setAddDialog(false)}>
              Cancel
            </Button>
            <Button 
              onClick={handleSubmitAdd}
              disabled={submittingAdd || !addDays || !addNote.trim()}
              className="bg-green-600 hover:bg-green-700"
              data-testid="confirm-add-btn"
            >
              {submittingAdd ? (
                <Loader2 className="w-4 h-4 mr-2 animate-spin" />
              ) : (
                <Plus className="w-4 h-4 mr-2" />
              )}
              Add Days
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
      
      {/* Deduct Days Dialog with Date Picker */}
      <Dialog open={deductDialog} onOpenChange={setDeductDialog}>
        <DialogContent className="max-w-2xl">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <Minus className="w-5 h-5 text-orange-600" />
              Deduct Compensation Days
            </DialogTitle>
            <DialogDescription>
              Select dates from {deductUserName}&apos;s roster for {selectedYear}. These dates will be marked as &quot;C&quot; (Compensation) in the roster.
            </DialogDescription>
          </DialogHeader>
          
          <div className="space-y-4 py-4">
            {/* Month selector */}
            <div className="space-y-2">
              <Label>Select Month</Label>
              <Select 
                value={String(deductMonth)} 
                onValueChange={(v) => setDeductMonth(parseInt(v))}
              >
                <SelectTrigger className="w-[180px]" data-testid="deduct-month-select">
                  <SelectValue placeholder="Month" />
                </SelectTrigger>
                <SelectContent>
                  {MONTH_NAMES.map((name, idx) => (
                    <SelectItem key={idx + 1} value={String(idx + 1)}>
                      {name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            
            {/* Date picker grid */}
            <div className="space-y-2">
              <Label>Select Dates ({selectedDates.length} selected)</Label>
              {loadingDates ? (
                <div className="flex items-center justify-center py-8">
                  <Loader2 className="w-5 h-5 animate-spin mr-2" />
                  <span>Loading dates...</span>
                </div>
              ) : (
                <div className="border rounded-lg p-3 max-h-64 overflow-y-auto">
                  <div className="grid grid-cols-7 gap-1 text-center text-xs font-medium mb-2">
                    <div>Sun</div>
                    <div>Mon</div>
                    <div>Tue</div>
                    <div>Wed</div>
                    <div>Thu</div>
                    <div>Fri</div>
                    <div>Sat</div>
                  </div>
                  <div className="grid grid-cols-7 gap-1">
                    {deductDates.map((dateInfo) => {
                      const isSelected = selectedDates.includes(dateInfo.date);
                      const isAlreadyC = dateInfo.is_compensation;
                      
                      return (
                        <button
                          key={dateInfo.date}
                          type="button"
                          onClick={() => toggleDateSelection(dateInfo.date)}
                          disabled={isAlreadyC}
                          className={`
                            p-2 rounded text-sm transition-colors
                            ${isAlreadyC 
                              ? 'bg-red-100 text-red-400 cursor-not-allowed' 
                              : isSelected 
                                ? 'bg-orange-500 text-white' 
                                : 'bg-gray-50 hover:bg-gray-100'
                            }
                          `}
                          title={isAlreadyC ? `Already marked as C` : `${dateInfo.weekday} - Current: ${dateInfo.code}`}
                        >
                          <div className="font-medium">{dateInfo.day}</div>
                          <div className="text-xs opacity-70">{dateInfo.code}</div>
                        </button>
                      );
                    })}
                  </div>
                  <div className="mt-2 text-xs text-muted-foreground flex gap-4">
                    <span className="flex items-center gap-1">
                      <div className="w-3 h-3 bg-orange-500 rounded"></div> Selected
                    </span>
                    <span className="flex items-center gap-1">
                      <div className="w-3 h-3 bg-red-100 rounded"></div> Already C
                    </span>
                  </div>
                </div>
              )}
            </div>
            
            {/* Note */}
            <div className="space-y-2">
              <Label htmlFor="deduct-note">Note * (required)</Label>
              <Textarea
                id="deduct-note"
                value={deductNote}
                onChange={(e) => setDeductNote(e.target.value)}
                placeholder="Enter reason for deduction..."
                rows={2}
                data-testid="deduct-note-input"
              />
            </div>
          </div>
          
          <DialogFooter>
            <div className="flex items-center justify-between w-full">
              <div className="text-sm text-muted-foreground">
                {selectedDates.length > 0 && (
                  <span className="font-medium text-orange-600">
                    {selectedDates.length} day{selectedDates.length > 1 ? 's' : ''} will be deducted
                  </span>
                )}
              </div>
              <div className="flex gap-2">
                <Button variant="outline" onClick={() => setDeductDialog(false)}>
                  Cancel
                </Button>
                <Button 
                  onClick={handleSubmitDeduct}
                  disabled={submittingDeduct || selectedDates.length === 0 || !deductNote.trim()}
                  className="bg-orange-600 hover:bg-orange-700"
                  data-testid="confirm-deduct-btn"
                >
                  {submittingDeduct ? (
                    <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                  ) : (
                    <Minus className="w-4 h-4 mr-2" />
                  )}
                  Deduct {selectedDates.length} Day{selectedDates.length !== 1 ? 's' : ''}
                </Button>
              </div>
            </div>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
