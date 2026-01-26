import React, { useState, useEffect, useCallback } from "react";
import axios from "axios";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "./ui/card";
import { Button } from "./ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "./ui/select";
import { Badge } from "./ui/badge";
import { Alert, AlertDescription } from "./ui/alert";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger, DialogFooter } from "./ui/dialog";
import { Label } from "./ui/label";
import { Input } from "./ui/input";
import { Save, Users, Calendar, Loader2, Send, EyeOff, CheckCircle, Clock, AlertTriangle, Wand2 } from "lucide-react";
import { toast } from "sonner";

const BACKEND_URL = process.env.REACT_APP_BACKEND_URL || "";
const API = `${BACKEND_URL}/api`;

// Backend stores semantic strings, frontend maps to display
// Backend values: "M", "E", "N", "OFF", "vacation", "compensation"
// Display values: "M", "E", "N", "OFF", "V", "C"

// Map backend stored value to display letter
const STORED_TO_DISPLAY = {
  M: "M",
  E: "E",
  N: "N",
  OFF: "OFF",
  vacation: "V",       // Backend "vacation" -> Display "V"
  compensation: "C",   // Backend "compensation" -> Display "C"
  // Backward compat for old data
  V: "V",
  C: "C",
  "": "-"
};

// Map display letter to backend stored value (for saving)
const DISPLAY_TO_STORED = {
  M: "M",
  E: "E",
  N: "N",
  OFF: "OFF",
  V: "vacation",         // Display "V" -> Store "vacation"
  C: "compensation",     // Display "C" -> Store "compensation"
  "": "",                // Empty string stays empty
  "-": "",               // Dash displays as empty, stores as empty
  null: "",              // null -> empty
  undefined: ""          // undefined -> empty
};

// Shift type colors - keyed by DISPLAY value
const SHIFT_COLORS = {
  M: "bg-blue-500 text-white",       // Morning
  E: "bg-orange-500 text-white",     // Evening
  N: "bg-purple-700 text-white",     // Night
  OFF: "bg-gray-400 text-white",     // Off
  V: "bg-green-500 text-white",      // Vacation
  C: "bg-red-500 text-white",        // Compensation
  "": "bg-gray-100 text-gray-400"    // Empty
};

// Display values for dropdown (what user selects)
const SHIFT_OPTIONS = ["M", "E", "N", "OFF", "V", "C", ""];

// Cell display - SINGLE LETTERS only
const SHIFT_DISPLAY = {
  M: "M",
  E: "E",
  N: "N",
  OFF: "OFF",
  V: "V",    // Show "V" in cell (not "Vacation")
  C: "C",    // Show "C" in cell (not "Compensation")
  "": "-"
};

// Legend labels - user-friendly full words
const SHIFT_LABELS = {
  M: "M - Morning",
  E: "E - Evening",
  N: "N - Night",
  OFF: "OFF - Off",
  V: "V - Vacation",       // Full word in legend
  C: "C - Compensation"    // Full word in legend
};

const WATCH_GROUPS = ["A", "B", "C", "D", "E", "F", "ADMIN"];

const MONTH_NAMES = [
  "January", "February", "March", "April", "May", "June",
  "July", "August", "September", "October", "November", "December"
];

const WEEKDAY_NAMES = ["SU", "MO", "TU", "WE", "TH", "FR", "SA"];

export default function RosterGrid({ user, token }) {
  const [selectedYear, setSelectedYear] = useState(2026);
  const [selectedMonth, setSelectedMonth] = useState(1); // January = 1
  const [gridData, setGridData] = useState([]);
  const [usersByWatch, setUsersByWatch] = useState({});
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [publishing, setPublishing] = useState(false);
  const [pendingChanges, setPendingChanges] = useState({});
  const [isPublished, setIsPublished] = useState(false);
  const [publicationInfo, setPublicationInfo] = useState(null);
  
  // Generate roster state
  const [generateDialog, setGenerateDialog] = useState(false);
  const [generating, setGenerating] = useState(false);
  const [generateWatch, setGenerateWatch] = useState("A");
  const [generateStartDate, setGenerateStartDate] = useState("");
  
  const isAdmin = user.role === "admin";

  const config = {
    headers: { Authorization: `Bearer ${token}` }
  };

  // Get number of days in selected month
  const getDaysInMonth = (year, month) => {
    return new Date(year, month, 0).getDate();
  };

  // Get weekday for a specific day
  const getWeekday = (year, month, day) => {
    const date = new Date(year, month - 1, day);
    return WEEKDAY_NAMES[date.getDay()];
  };

  // Generate array of days for the month
  const daysInMonth = getDaysInMonth(selectedYear, selectedMonth);
  const days = Array.from({ length: daysInMonth }, (_, i) => i + 1);

  // Fetch grid data
  const fetchGridData = useCallback(async () => {
    setLoading(true);
    try {
      const [gridResponse, watchResponse] = await Promise.all([
        axios.get(`${API}/roster-grid/${selectedYear}/${selectedMonth}`, config),
        axios.get(`${API}/roster-grid/users-by-watch`, config)
      ]);
      
      // Handle response format with publication info
      const data = gridResponse.data;
      if (data && data.roster_data !== undefined) {
        // New format with publication info
        setGridData(data.roster_data || []);
        setIsPublished(Boolean(data.is_published));
        setPublicationInfo(data.publication || null);
      } else if (Array.isArray(data)) {
        // Legacy format (array directly)
        setGridData(data);
        setIsPublished(true);
        setPublicationInfo(null);
      } else {
        // Fallback
        setGridData([]);
        setIsPublished(false);
        setPublicationInfo(null);
      }
      setUsersByWatch(watchResponse.data || {});
    } catch (error) {
      console.error("Error fetching roster grid:", error);
      // Defensive error handling
      let errorMsg = "Failed to load roster grid";
      try {
        if (error.response?.data?.detail) {
          errorMsg = String(error.response.data.detail);
        } else if (error.message) {
          errorMsg = String(error.message);
        }
      } catch (e) {
        // Keep default message
      }
      toast.error(errorMsg);
    } finally {
      setLoading(false);
    }
  }, [selectedYear, selectedMonth, token]);

  useEffect(() => {
    fetchGridData();
    setPendingChanges({}); // Clear pending changes when month/year changes
  }, [fetchGridData]);

  // Publish roster
  const handlePublish = async () => {
    setPublishing(true);
    try {
      await axios.post(`${API}/roster/publish`, {
        month: selectedMonth,
        year: selectedYear
      }, config);
      toast.success(`Published ${MONTH_NAMES[selectedMonth - 1]} ${selectedYear}`);
      fetchGridData(); // Refresh to get updated publication status
    } catch (error) {
      console.error("Error publishing roster:", error);
      // Defensive error handling
      let errorMsg = "Failed to publish roster";
      try {
        if (typeof error.response?.data?.detail === "string") {
          errorMsg = error.response.data.detail;
        } else if (error.message) {
          errorMsg = String(error.message);
        }
      } catch (e) {
        // Keep default
      }
      toast.error(errorMsg);
    } finally {
      setPublishing(false);
    }
  };

  // Unpublish roster
  const handleUnpublish = async () => {
    setPublishing(true);
    try {
      await axios.post(`${API}/roster/unpublish`, {
        month: selectedMonth,
        year: selectedYear
      }, config);
      toast.success(`Unpublished ${MONTH_NAMES[selectedMonth - 1]} ${selectedYear}`);
      fetchGridData(); // Refresh to get updated publication status
    } catch (error) {
      console.error("Error unpublishing roster:", error);
      // Defensive error handling
      let errorMsg = "Failed to unpublish roster";
      try {
        if (typeof error.response?.data?.detail === "string") {
          errorMsg = error.response.data.detail;
        } else if (error.message) {
          errorMsg = String(error.message);
        }
      } catch (e) {
        // Keep default
      }
      toast.error(errorMsg);
    } finally {
      setPublishing(false);
    }
  };

  // Generate roster for a watch group
  const handleGenerate = async () => {
    if (!generateStartDate) {
      toast.error("Please select a cycle start date");
      return;
    }

    setGenerating(true);
    try {
      const response = await axios.post(`${API}/roster-grid/generate`, {
        year: selectedYear,
        month: selectedMonth,
        watch: generateWatch,
        start_date: generateStartDate
      }, config);

      if (response.data && response.data.ok === true) {
        const { updatedCount, fromDate, toDate, usersCount } = response.data;
        toast.success(`Roster generated: ${updatedCount} cells from ${fromDate} to ${toDate} (${usersCount} users)`);
        setPendingChanges({}); // Clear any pending changes
        setGenerateDialog(false); // Close dialog
        fetchGridData(); // Refresh currently viewed month
      } else {
        toast.success(response.data?.message || "Roster generated");
        setPendingChanges({});
        setGenerateDialog(false);
        fetchGridData();
      }
    } catch (error) {
      console.error("Error generating roster:", error);
      let errorMsg = "Failed to generate roster";
      try {
        if (typeof error.response?.data?.detail === "string") {
          errorMsg = error.response.data.detail;
        } else if (error.message) {
          errorMsg = String(error.message);
        }
      } catch (e) {
        // Keep default
      }
      toast.error(errorMsg);
    } finally {
      setGenerating(false);
    }
  };

  // Get shift value for a user on a specific day (returns display value)
  const getShiftValue = (userId, day) => {
    // Check pending changes first (these are already in display format)
    const key = `${userId}-${day}`;
    if (pendingChanges[key] !== undefined) {
      const pendingVal = pendingChanges[key];
      // Normalize: if pending value is "-" or empty, return ""
      return (pendingVal === "-" || pendingVal === null) ? "" : pendingVal;
    }
    
    // Then check grid data (convert from stored to display format)
    const userData = gridData.find(g => g.user_id === userId);
    const storedValue = userData?.shifts?.[String(day)] || "";
    // Map stored value to display value, default to "" for unknown/empty
    const displayValue = STORED_TO_DISPLAY[storedValue];
    // Return "" for empty values (not "-"), let the cell render handle the dash display
    return displayValue === "-" ? "" : (displayValue || "");
  };

  // Handle cell change
  const handleCellChange = (userId, day, value) => {
    if (!isAdmin) return;
    
    const key = `${userId}-${day}`;
    setPendingChanges(prev => ({
      ...prev,
      [key]: value
    }));
  };

  // Save all pending changes
  const saveChanges = async () => {
    if (Object.keys(pendingChanges).length === 0) {
      toast.info("No changes to save");
      return;
    }

    setSaving(true);
    try {
      // Convert pending changes to cells array with proper normalization
      const cells = Object.entries(pendingChanges).map(([key, value]) => {
        // Key format is "userId-day" where userId is a UUID with dashes
        // Split from the last dash to get the day number
        const lastDashIndex = key.lastIndexOf("-");
        const userId = key.substring(0, lastDashIndex);
        const day = key.substring(lastDashIndex + 1);
        // Normalize value: "-", null, undefined -> "" (empty string)
        let normalizedValue = value;
        if (value === "-" || value === null || value === undefined) {
          normalizedValue = "";
        }
        // Convert display value to stored format
        const storedValue = DISPLAY_TO_STORED[normalizedValue] !== undefined 
          ? DISPLAY_TO_STORED[normalizedValue] 
          : normalizedValue;
        
        return {
          user_id: userId,
          day: parseInt(day),
          value: storedValue
        };
      });

      const response = await axios.put(`${API}/roster-grid`, {
        year: selectedYear,
        month: selectedMonth,
        cells: cells
      }, config);

      // Check if response indicates success
      if (response.data && response.data.ok === true) {
        toast.success(`Saved ${cells.length} changes!`);
        setPendingChanges({}); // Clear dirty changes only on success
        fetchGridData(); // Refresh data with fresh snapshot
      } else {
        // Response didn't have ok:true, treat as partial success
        const msg = response.data?.message || "Save completed";
        toast.success(msg);
        setPendingChanges({});
        fetchGridData();
      }
    } catch (error) {
      console.error("Error saving roster grid:", error);
      // Defensive error handling - never render objects directly
      let errorMsg = "Failed to save changes";
      try {
        if (error.response?.data) {
          const data = error.response.data;
          // Handle various error formats
          if (typeof data === "string") {
            errorMsg = data;
          } else if (typeof data.detail === "string") {
            errorMsg = data.detail;
          } else if (typeof data.message === "string") {
            errorMsg = data.message;
          } else if (data.detail && typeof data.detail === "object") {
            // FastAPI validation error format
            errorMsg = JSON.stringify(data.detail);
          } else {
            errorMsg = JSON.stringify(data);
          }
        } else if (error.message) {
          errorMsg = error.message;
        }
      } catch (e) {
        errorMsg = "Failed to save changes";
      }
      toast.error(String(errorMsg));
      // Keep dirty changes on error - don't clear pendingChanges
    } finally {
      setSaving(false);
    }
  };

  // Years for selector - current year through 2040
  const currentYear = new Date().getFullYear();
  const years = Array.from({ length: 2040 - currentYear + 1 }, (_, i) => currentYear + i);

  // Check if there are pending changes
  const hasChanges = Object.keys(pendingChanges).length > 0;

  return (
    <Card className="mt-6">
      <CardHeader>
        <div className="flex items-center justify-between flex-wrap gap-4">
          <div>
            <CardTitle className="flex items-center gap-2">
              <Calendar className="w-5 h-5" />
              Manual Roster Editor
            </CardTitle>
            <CardDescription>
              {isAdmin 
                ? "Click on cells to assign shifts. Save when done."
                : "View the monthly roster schedule (read-only)"}
            </CardDescription>
          </div>
          
          <div className="flex items-center gap-3 flex-wrap">
            {/* Month Selector */}
            <Select 
              value={String(selectedMonth)} 
              onValueChange={(v) => setSelectedMonth(parseInt(v))}
            >
              <SelectTrigger className="w-[140px]" data-testid="month-selector">
                <SelectValue placeholder="Select month" />
              </SelectTrigger>
              <SelectContent>
                {MONTH_NAMES.map((name, idx) => (
                  <SelectItem key={idx + 1} value={String(idx + 1)}>
                    {name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>

            {/* Year Selector */}
            <Select 
              value={String(selectedYear)} 
              onValueChange={(v) => setSelectedYear(parseInt(v))}
            >
              <SelectTrigger className="w-[100px]" data-testid="year-selector">
                <SelectValue placeholder="Year" />
              </SelectTrigger>
              <SelectContent>
                {years.map(year => (
                  <SelectItem key={year} value={String(year)}>
                    {year}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>

            {/* Save Button (Admin only) */}
            {isAdmin && (
              <Button 
                onClick={saveChanges} 
                disabled={!hasChanges || saving}
                data-testid="save-roster-btn"
              >
                {saving ? (
                  <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                ) : (
                  <Save className="w-4 h-4 mr-2" />
                )}
                {saving ? "Saving..." : `Save ${hasChanges ? `(${Object.keys(pendingChanges).length})` : ""}`}
              </Button>
            )}

            {/* Publish/Unpublish Button (Admin only) */}
            {isAdmin && (
              isPublished ? (
                <Button 
                  variant="outline"
                  onClick={handleUnpublish} 
                  disabled={publishing}
                  data-testid="unpublish-roster-btn"
                >
                  {publishing ? (
                    <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                  ) : (
                    <EyeOff className="w-4 h-4 mr-2" />
                  )}
                  Unpublish
                </Button>
              ) : (
                <Button 
                  variant="default"
                  onClick={handlePublish} 
                  disabled={publishing}
                  data-testid="publish-roster-btn"
                  className="bg-green-600 hover:bg-green-700"
                >
                  {publishing ? (
                    <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                  ) : (
                    <Send className="w-4 h-4 mr-2" />
                  )}
                  Publish to Workers
                </Button>
              )
            )}

            {/* Generate Roster Button (Admin only) */}
            {isAdmin && (
              <Dialog open={generateDialog} onOpenChange={setGenerateDialog}>
                <DialogTrigger asChild>
                  <Button 
                    variant="outline"
                    data-testid="generate-roster-btn"
                  >
                    <Wand2 className="w-4 h-4 mr-2" />
                    Generate
                  </Button>
                </DialogTrigger>
                <DialogContent>
                  <DialogHeader>
                    <DialogTitle>Generate Roster for {selectedYear}</DialogTitle>
                    <DialogDescription>
                      Generates shifts from selected date to end of year (Dec 31, {selectedYear}).
                      Dates before start remain unchanged.
                    </DialogDescription>
                  </DialogHeader>
                  <div className="space-y-4 py-4">
                    <div className="space-y-2">
                      <Label htmlFor="watch-select">Watch Group</Label>
                      <Select value={generateWatch} onValueChange={setGenerateWatch}>
                        <SelectTrigger id="watch-select" data-testid="generate-watch-select">
                          <SelectValue placeholder="Select watch group" />
                        </SelectTrigger>
                        <SelectContent>
                          {["A", "B", "C", "D", "E", "F"].map(w => (
                            <SelectItem key={w} value={w}>Watch {w}</SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                      <p className="text-xs text-muted-foreground">
                        Watch A: M, M, M, M, OFF, OFF, OFF, OFF cycle<br/>
                        Watch B-F: E, E, N, N, OFF, OFF, OFF, OFF cycle
                      </p>
                    </div>
                    <div className="space-y-2">
                      <Label htmlFor="start-date">Cycle Start Date</Label>
                      <Input
                        id="start-date"
                        type="date"
                        value={generateStartDate}
                        onChange={(e) => setGenerateStartDate(e.target.value)}
                        data-testid="generate-start-date"
                      />
                      <p className="text-xs text-muted-foreground">
                        Pattern starts from this date. ADMIN users: Fri+Sat OFF, other days M.
                      </p>
                    </div>
                  </div>
                  <DialogFooter>
                    <Button variant="outline" onClick={() => setGenerateDialog(false)}>
                      Cancel
                    </Button>
                    <Button 
                      onClick={handleGenerate} 
                      disabled={generating || !generateStartDate}
                      data-testid="confirm-generate-btn"
                    >
                      {generating ? (
                        <>
                          <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                          Generating...
                        </>
                      ) : (
                        <>
                          <Wand2 className="w-4 h-4 mr-2" />
                          Generate Roster
                        </>
                      )}
                    </Button>
                  </DialogFooter>
                </DialogContent>
              </Dialog>
            )}
          </div>
        </div>

        {/* Publication Status Banner */}
        <div className="flex items-center gap-2 mt-3">
          {isPublished ? (
            <Badge variant="default" className="bg-green-600 flex items-center gap-1">
              <CheckCircle className="w-3 h-3" />
              Published
            </Badge>
          ) : (
            <Badge variant="secondary" className="flex items-center gap-1">
              <Clock className="w-3 h-3" />
              Not Published
            </Badge>
          )}
          {publicationInfo && publicationInfo.published_at && (
            <span className="text-xs text-muted-foreground">
              {isPublished 
                ? `Published on ${new Date(publicationInfo.published_at).toLocaleDateString()} by ${publicationInfo.published_by_name}`
                : `Last published: ${new Date(publicationInfo.published_at).toLocaleDateString()}`
              }
            </span>
          )}
        </div>

        {/* Legend */}
        <div className="flex flex-wrap gap-2 mt-4">
          <span className="text-sm font-medium mr-2">Legend:</span>
          {SHIFT_OPTIONS.filter(s => s !== "").map(shift => (
            <Badge 
              key={shift} 
              className={`${SHIFT_COLORS[shift]} text-xs`}
            >
              {SHIFT_LABELS[shift]}
            </Badge>
          ))}
        </div>
      </CardHeader>

      <CardContent>
        {loading ? (
          <div className="flex items-center justify-center py-12">
            <Loader2 className="w-8 h-8 animate-spin text-primary" />
            <span className="ml-2">Loading roster...</span>
          </div>
        ) : !isPublished && !isAdmin ? (
          /* Not published banner for workers */
          <Alert variant="default" className="border-yellow-500 bg-yellow-50 dark:bg-yellow-950">
            <AlertTriangle className="h-4 w-4 text-yellow-600" />
            <AlertDescription className="text-yellow-800 dark:text-yellow-200">
              <strong>Not published yet.</strong> The roster for {MONTH_NAMES[selectedMonth - 1]} {selectedYear} has not been published by the administrator. Please check back later.
            </AlertDescription>
          </Alert>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-sm" data-testid="roster-grid-table">
              <thead>
                {/* Day numbers row */}
                <tr className="bg-muted">
                  <th className="border p-2 text-left sticky left-0 bg-muted z-10 min-w-[150px]">
                    <div className="flex items-center gap-2">
                      <Users className="w-4 h-4" />
                      Employee / Date
                    </div>
                  </th>
                  {days.map(day => (
                    <th 
                      key={day} 
                      className="border p-1 text-center min-w-[40px]"
                    >
                      <div className="font-bold">{day}</div>
                      <div className="text-xs font-normal text-muted-foreground">
                        {getWeekday(selectedYear, selectedMonth, day)}
                      </div>
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {WATCH_GROUPS.map(watchGroup => {
                  // Get users in this watch group
                  const usersInGroup = (usersByWatch[watchGroup] || []);
                  
                  if (usersInGroup.length === 0) return null;

                  return (
                    <React.Fragment key={watchGroup}>
                      {/* Watch group header row */}
                      <tr className="bg-primary/10">
                        <td 
                          colSpan={daysInMonth + 1} 
                          className="border p-2 font-bold text-primary"
                        >
                          {watchGroup === "ADMIN" ? "ADMIN" : `${watchGroup} WATCH`}
                        </td>
                      </tr>
                      
                      {/* User rows in this watch group */}
                      {usersInGroup.map(watchUser => (
                        <tr key={watchUser.id} className="hover:bg-muted/50">
                          <td className="border p-2 sticky left-0 bg-background z-10 font-medium">
                            {watchUser.name}
                          </td>
                          {days.map(day => {
                            const value = getShiftValue(watchUser.id, day);
                            const isPending = pendingChanges[`${watchUser.id}-${day}`] !== undefined;
                            const displayValue = SHIFT_DISPLAY[value] || value || "-";
                            
                            return (
                              <td 
                                key={day} 
                                className={`border p-0 text-center ${isPending ? "ring-2 ring-yellow-500" : ""}`}
                              >
                                {isAdmin ? (
                                  <select
                                    value={value}
                                    onChange={(e) => handleCellChange(watchUser.id, day, e.target.value)}
                                    className={`w-full h-8 text-center text-xs font-bold cursor-pointer border-0 ${SHIFT_COLORS[value] || SHIFT_COLORS[""]}`}
                                    data-testid={`cell-${watchUser.id}-${day}`}
                                  >
                                    <option value="">-</option>
                                    {SHIFT_OPTIONS.filter(s => s !== "").map(opt => (
                                      <option key={opt} value={opt}>{SHIFT_DISPLAY[opt]}</option>
                                    ))}
                                  </select>
                                ) : (
                                  <div 
                                    className={`w-full h-8 flex items-center justify-center text-xs font-bold ${SHIFT_COLORS[value] || SHIFT_COLORS[""]}`}
                                    data-testid={`cell-${watchUser.id}-${day}`}
                                  >
                                    {displayValue}
                                  </div>
                                )}
                              </td>
                            );
                          })}
                        </tr>
                      ))}
                    </React.Fragment>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </CardContent>
    </Card>
  );
}