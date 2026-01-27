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
import { 
  Loader2, Calculator, RefreshCw, Plus, Minus, History, 
  Trash2, ChevronDown, ChevronUp, Calendar
} from "lucide-react";
import { toast } from "sonner";

const BACKEND_URL = process.env.REACT_APP_BACKEND_URL || "";
const API = `${BACKEND_URL}/api`;

export default function CompensationTable({ user, token }) {
  const [selectedYear, setSelectedYear] = useState(new Date().getFullYear());
  const [availableYears, setAvailableYears] = useState([]);
  const [balances, setBalances] = useState([]);
  const [totals, setTotals] = useState({});
  const [workerData, setWorkerData] = useState(null);
  const [loading, setLoading] = useState(false);
  const [loadingYears, setLoadingYears] = useState(false);
  
  // Entry dialog state
  const [entryDialog, setEntryDialog] = useState(false);
  const [entryType, setEntryType] = useState("ADD");
  const [entryUserId, setEntryUserId] = useState(null);
  const [entryUserName, setEntryUserName] = useState("");
  const [entryDays, setEntryDays] = useState("");
  const [entryNote, setEntryNote] = useState("");
  const [submittingEntry, setSubmittingEntry] = useState(false);
  
  // History expanded state per user
  const [expandedHistory, setExpandedHistory] = useState({});
  
  const isAdmin = user.role === "admin";
  
  const config = {
    headers: { Authorization: `Bearer ${token}` }
  };
  
  // Admin years (all years from 2020-2040)
  const currentYear = new Date().getFullYear();
  const adminYears = Array.from({ length: 2040 - 2020 + 1 }, (_, i) => 2020 + i);
  
  // Fetch available years for worker
  const fetchWorkerYears = useCallback(async () => {
    if (isAdmin) return;
    
    setLoadingYears(true);
    try {
      const response = await axios.get(`${API}/compensation/me/years`, config);
      const years = response.data.years || [];
      setAvailableYears(years);
      
      // Set default to current year if available, otherwise first available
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
        // Admin: fetch all users
        const response = await axios.get(
          `${API}/compensation?year=${selectedYear}`,
          config
        );
        setBalances(response.data.balances || []);
        setTotals(response.data.totals || {});
        setWorkerData(null);
      } else {
        // Worker: fetch own data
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
  
  // Initial load
  useEffect(() => {
    if (!isAdmin) {
      fetchWorkerYears();
    }
  }, [fetchWorkerYears, isAdmin]);
  
  // Fetch data when year changes
  useEffect(() => {
    if (isAdmin || availableYears.length > 0) {
      fetchCompensation();
    }
  }, [fetchCompensation, isAdmin, availableYears]);
  
  // Open entry dialog
  const openEntryDialog = (userId, userName, type) => {
    setEntryUserId(userId);
    setEntryUserName(userName);
    setEntryType(type);
    setEntryDays("");
    setEntryNote("");
    setEntryDialog(true);
  };
  
  // Submit entry
  const handleSubmitEntry = async () => {
    if (!entryDays || parseInt(entryDays) <= 0) {
      toast.error("Days must be greater than 0");
      return;
    }
    if (!entryNote.trim()) {
      toast.error("Note is required");
      return;
    }
    
    setSubmittingEntry(true);
    try {
      await axios.post(`${API}/compensation/entry`, {
        user_id: entryUserId,
        year: selectedYear,
        type: entryType,
        days: parseInt(entryDays),
        note: entryNote.trim()
      }, config);
      
      toast.success(`${entryType === "ADD" ? "Added" : "Deducted"} ${entryDays} days for ${entryUserName}`);
      setEntryDialog(false);
      fetchCompensation();
    } catch (error) {
      console.error("Error creating entry:", error);
      let errorMsg = "Failed to create entry";
      if (error.response?.data?.detail) {
        errorMsg = String(error.response.data.detail);
      }
      toast.error(errorMsg);
    } finally {
      setSubmittingEntry(false);
    }
  };
  
  // Delete entry
  const handleDeleteEntry = async (entryId, entryType, days, userName) => {
    if (!confirm(`Delete ${entryType} ${days} days entry?`)) return;
    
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

  // Render entries list (used by both admin and worker views)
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
              <div className="flex items-center gap-2">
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
              </div>
              <div className="mt-1 text-muted-foreground">
                {entry.note}
              </div>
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
              {/* Year Selector - only available years */}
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
              
              {/* Refresh Button */}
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
              {/* Balance Summary */}
              <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-4">
                <div className="bg-gray-50 p-4 rounded-lg text-center">
                  <div className="text-sm text-muted-foreground">Opening</div>
                  <div className="text-2xl font-bold">{workerData.opening_total}</div>
                  <div className="text-xs text-muted-foreground">
                    Base {workerData.opening_base} + Carry {workerData.carry_in}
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
              
              {/* Entry History */}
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
            {/* Year Selector */}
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
            
            {/* Refresh Button */}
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
                  <th className="border p-2 text-center font-medium w-24">
                    <span title="20 base + carry-in from previous year">Opening</span>
                  </th>
                  <th className="border p-2 text-center font-medium w-20">
                    <span className="text-green-600">Added</span>
                  </th>
                  <th className="border p-2 text-center font-medium w-20">
                    <span className="text-orange-600">Deducted</span>
                  </th>
                  <th className="border p-2 text-center font-medium w-20">
                    <span className="text-blue-600" title="Count of C cells in roster">Used (C)</span>
                  </th>
                  <th className="border p-2 text-center font-medium w-24">
                    <span className="text-purple-600">Remaining</span>
                  </th>
                  <th className="border p-2 text-center font-medium w-40">Actions</th>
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
                              onClick={() => openEntryDialog(balance.user_id, balance.user_name, "ADD")}
                              className="text-green-600 hover:text-green-700 h-7 px-2"
                              data-testid={`add-days-${balance.user_id}`}
                            >
                              <Plus className="w-3 h-3 mr-1" />
                              Add
                            </Button>
                            <Button
                              variant="outline"
                              size="sm"
                              onClick={() => openEntryDialog(balance.user_id, balance.user_name, "DEDUCT")}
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
                      
                      {/* Expanded history row */}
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
      
      {/* Add/Deduct Entry Dialog */}
      <Dialog open={entryDialog} onOpenChange={setEntryDialog}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              {entryType === "ADD" ? (
                <>
                  <Plus className="w-5 h-5 text-green-600" />
                  Add Compensation Days
                </>
              ) : (
                <>
                  <Minus className="w-5 h-5 text-orange-600" />
                  Deduct Compensation Days
                </>
              )}
            </DialogTitle>
            <DialogDescription>
              {entryType === "ADD" 
                ? `Add compensation days to ${entryUserName}'s balance for ${selectedYear}.`
                : `Deduct compensation days from ${entryUserName}'s balance for ${selectedYear}.`
              }
            </DialogDescription>
          </DialogHeader>
          
          <div className="space-y-4 py-4">
            <div className="space-y-2">
              <Label htmlFor="entry-days">Number of Days *</Label>
              <Input
                id="entry-days"
                type="number"
                min="1"
                value={entryDays}
                onChange={(e) => setEntryDays(e.target.value)}
                placeholder="Enter days"
                data-testid="entry-days-input"
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="entry-note">Note * (required)</Label>
              <Textarea
                id="entry-note"
                value={entryNote}
                onChange={(e) => setEntryNote(e.target.value)}
                placeholder="Enter reason for this entry..."
                rows={3}
                data-testid="entry-note-input"
              />
            </div>
          </div>
          
          <DialogFooter>
            <Button variant="outline" onClick={() => setEntryDialog(false)}>
              Cancel
            </Button>
            <Button 
              onClick={handleSubmitEntry}
              disabled={submittingEntry || !entryDays || !entryNote.trim()}
              className={entryType === "ADD" ? "bg-green-600 hover:bg-green-700" : "bg-orange-600 hover:bg-orange-700"}
              data-testid="confirm-entry-btn"
            >
              {submittingEntry ? (
                <Loader2 className="w-4 h-4 mr-2 animate-spin" />
              ) : entryType === "ADD" ? (
                <Plus className="w-4 h-4 mr-2" />
              ) : (
                <Minus className="w-4 h-4 mr-2" />
              )}
              {entryType === "ADD" ? "Add Days" : "Deduct Days"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </Card>
  );
}
