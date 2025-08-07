/* eslint-disable @typescript-eslint/no-unused-vars */
"use client";
import { useEffect, useState } from 'react';
import { useUserStore } from '@/store/user-store';
import { useWalletStore } from '@/store/wallet-store';
import { IRequest } from '@/app/(models)/payment';
import { differenceInHours, format, formatDistanceToNow } from 'date-fns';
import {
    ColumnDef,
    ColumnFiltersState,
    flexRender,
    getCoreRowModel,
    getFilteredRowModel,
    getPaginationRowModel,
    getSortedRowModel,
    SortingState,
    useReactTable,
    VisibilityState,
} from "@tanstack/react-table";
import { ArrowUpDown, ChevronDown, RefreshCw, Filter, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
    DropdownMenu,
    DropdownMenuCheckboxItem,
    DropdownMenuContent,
    DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Input } from "@/components/ui/input";
import {
    Table,
    TableBody,
    TableCell,
    TableHead,
    TableHeader,
    TableRow,
} from "@/components/ui/table";
import { Checkbox } from '@/components/ui/checkbox';
import {
    Select,
    SelectContent,
    SelectItem,
    SelectTrigger,
    SelectValue,
} from "@/components/ui/select";

const Requests = () => {
    const { id: userId } = useUserStore();
    const { accountId, isConnected } = useWalletStore();
    const [requests, setRequests] = useState<IRequest[]>([]);
    const [isLoading, setIsLoading] = useState(false);
    const [isManualRefresh, setIsManualRefresh] = useState(false);
    const [sorting, setSorting] = useState<SortingState>([]);
    const [columnFilters, setColumnFilters] = useState<ColumnFiltersState>([]);
    const [columnVisibility, setColumnVisibility] = useState<VisibilityState>({});
    const [rowSelection, setRowSelection] = useState({});

    const columns: ColumnDef<IRequest>[] = [
        {
            id: "select",
            header: ({ table }) => (
                <Checkbox
                    checked={
                        table.getIsAllPageRowsSelected() ||
                        (table.getIsSomePageRowsSelected() && "indeterminate")
                    }
                    onCheckedChange={(value) => table.toggleAllPageRowsSelected(!!value)}
                    aria-label="Select all"
                />
            ),
            cell: ({ row }) => (
                <Checkbox
                    checked={row.getIsSelected()}
                    onCheckedChange={(value) => row.toggleSelected(!!value)}
                    aria-label="Select row"
                />
            ),
            enableSorting: false,
            enableHiding: false,
        },
        {
            accessorKey: "createdAt",
            header: ({ column }) => {
                return (
                    <Button
                        variant="ghost"
                        onClick={() => column.toggleSorting(column.getIsSorted() === "asc")}
                        className='cursor-pointer'
                    >
                        Date Created
                        <ArrowUpDown className="ml-2 h-4 w-4" />
                    </Button>
                )
            },
            cell: ({ row }) => {
                const createdAt = new Date(row.getValue("createdAt"));
                const isOld = differenceInHours(new Date(), createdAt) > 24;
                const display = isOld
                    ? format(createdAt, "MMM d, yyyy h:mm a")
                    : formatDistanceToNow(createdAt, { addSuffix: true });
                return <div>{display}</div>
            },
        },
        {
            accessorKey: "updatedAt",
            header: ({ column }) => {
                return (
                    <Button
                        variant="ghost"
                        onClick={() => column.toggleSorting(column.getIsSorted() === "asc")}
                        className='cursor-pointer'
                    >
                        Date Updated
                        <ArrowUpDown className="ml-2 h-4 w-4" />
                    </Button>
                )
            },
            cell: ({ row }) => {
                const updatedAt = new Date(row.getValue("updatedAt"));
                const isOld = differenceInHours(new Date(), updatedAt) > 24;
                const display = isOld
                    ? format(updatedAt, "MMM d, yyyy h:mm a")
                    : formatDistanceToNow(updatedAt, { addSuffix: true });
                return <div>{display}</div>
            },
        },
        {
            accessorKey: "expiresAt",
            header: ({ column }) => {
                return (
                    <Button
                        variant="ghost"
                        onClick={() => column.toggleSorting(column.getIsSorted() === "asc")}
                        className='cursor-pointer'
                    >
                        Expires At
                        <ArrowUpDown className="ml-2 h-4 w-4" />
                    </Button>
                )
            },
            cell: ({ row }) => {
                const raw = row.getValue("expiresAt") as string | number;
                const expiresAt = new Date(raw);
        
                if (!raw || isNaN(expiresAt.getTime())) {
                    return <div className="text-gray-500">-</div>;
                }
                
                const isOld = differenceInHours(new Date(), expiresAt) > 24;
                const display = isOld
                    ? format(expiresAt, "MMM d, yyyy h:mm a")
                    : formatDistanceToNow(expiresAt, { addSuffix: true });
                
                const isExpired = new Date(expiresAt) < new Date();
                
                return (
                    <div className={isExpired ? "text-red-600" : "text-gray-900"}>
                        {display}
                    </div>
                );
            },
        },
        {
            accessorKey: "amount",
            header: ({ column }) => {
                return (
                    <Button
                        variant="ghost"
                        onClick={() => column.toggleSorting(column.getIsSorted() === "asc")}
                        className='cursor-pointer'
                    >
                        Amount
                        <ArrowUpDown className="ml-2 h-4 w-4" />
                    </Button>
                )
            },
            cell: ({ row }) => {
                const amount = parseFloat(row.getValue("amount"));
                const formatted = new Intl.NumberFormat("en-US").format(amount);
                return <div className="text-center font-medium">{formatted} HBAR</div>
            },
        },
        {
            accessorKey: "notes",
            header: "Notes",
            cell: ({ row }) => {
                const notes = row.getValue("notes") as string;
                return (
                    <div className="max-w-xs truncate" title={notes}>
                        {notes || <span className="text-gray-500">-</span>}
                    </div>
                );
            },
        },
        {
            accessorKey: "status",
            header: "Status",
            cell: ({ row }) => {
                const status = row.getValue("status") as string;
                const statusColors = {
                    "OPEN": "bg-blue-100 text-blue-800",
                    "IN_PROGRESS": "bg-amber-100 text-amber-800",
                    "FULFILLED": "bg-green-100 text-green-800",
                    "CANCELED": "bg-red-100 text-red-800",
                    "EXPIRED": "bg-gray-100 text-gray-800",
                };
                return (
                    <div className={`px-2 py-1 rounded-full text-xs font-medium text-center ${statusColors[status as keyof typeof statusColors] || 'bg-gray-100 text-gray-800'}`}>
                        {status}
                    </div>
                );
            },
        },
        {
            accessorKey: "_id",
            header: "Request Link",
            cell: ({ row }) => {
                const paymentId = row.getValue("_id") as string;
                return paymentId ? (
                    <a 
                        target="_blank"
                        rel="noopener noreferrer"
                        href={`/request/${paymentId}`}
                        className="text-blue-600 hover:underline"
                    >
                        View Payment
                    </a>
                ) : (
                    <div className="text-gray-500">-</div>
                );
            },
        },
    ]

    const table = useReactTable({
        data: requests,
        columns,
        onSortingChange: setSorting,
        onColumnFiltersChange: setColumnFilters,
        getCoreRowModel: getCoreRowModel(),
        getPaginationRowModel: getPaginationRowModel(),
        getSortedRowModel: getSortedRowModel(),
        getFilteredRowModel: getFilteredRowModel(),
        onColumnVisibilityChange: setColumnVisibility,
        onRowSelectionChange: setRowSelection,
        state: {
            sorting,
            columnFilters,
            columnVisibility,
            rowSelection,
        },
        initialState: {
            pagination: {
                pageSize: 10,
            },
        },
    })

    const fetchRequests = async (showLoading = false) => {
        if (!userId || !accountId || !isConnected) {
            return;
        }

        try {
            // Only show loading when explicitly requested (manual refresh)
            if (showLoading) {
                setIsLoading(true);
            }

            const response = await fetch(`/api/ai/requests?userID=${userId}`, {
                method: "GET",
                headers: {
                    "Content-Type": "application/json",
                    "Authorization": `Wallet ${accountId}`
                }
            });
            
            if (response.ok) {
                const data = await response.json();

                const sortedData = data.sort((a: IRequest, b: IRequest) => {
                    const dateA = new Date(a.createdAt);
                    const dateB = new Date(b.createdAt);
                    return dateB.getTime() - dateA.getTime();
                });

                setRequests(sortedData);
            } else {
                const errorText = await response.text();
                console.error(`HTTP ${response.status}: ${errorText}`);
            }
        } catch (error) {
            console.error('Error fetching requests:', error);
        } finally {
            if (showLoading) {
                setIsLoading(false);
            }
            // Reset the manual refresh flag
            setIsManualRefresh(false);
        }
    };

    // Manual refresh handler
    const handleManualRefresh = () => {
        setIsManualRefresh(true);
        fetchRequests(true); // Pass true to show loading
    };
    

    useEffect(() => {
        // Fetch requests for the first time
        fetchRequests(false);
        
        const interval: NodeJS.Timeout = setInterval(() => {
            fetchRequests(false);
        }, 60000);
        
        // Cleanup function
        return () => clearInterval(interval);
    }, [userId, accountId, isConnected]);

    // Helper function untuk mendapatkan unique status values
    const getUniqueStatuses = () => {
        const statuses = requests.map(request => request.status);
        return [...new Set(statuses)];
    };

    // Helper function untuk clear filters
    const clearFilters = () => {
        table.getColumn("notes")?.setFilterValue("");
        table.getColumn("status")?.setFilterValue("");
    };

    // Check if any filters are active
    const hasActiveFilters = () => {
        return  (table.getColumn("notes")?.getFilterValue() as string) ||
                (table.getColumn("status")?.getFilterValue() as string);
    };

    // Function to get display name for column
    const getColumnDisplayName = (columnId: string) => {
        const displayNames: { [key: string]: string } = {
            createdAt: "Date Created",
            updatedAt: "Date Updated", 
            expiresAt: "Expires At",
            amount: "Amount",
            notes: "Notes",
            status: "Status",
            _id: "Request Link"
        };
        return displayNames[columnId] || columnId;
    };

    if (isLoading && isManualRefresh) {
        return (
            <div className="flex justify-center py-6">
                <RefreshCw className="h-10 w-10 animate-spin text-gray-600" />
            </div>
        );
    }

    return (
        <div className="w-full">
            <div className="flex flex-col space-y-4 py-4">
                {/* Header */}
                <div className="flex justify-between items-center">
                    <h2 className="text-2xl font-bold">Payment Requests</h2>
                    <Button onClick={handleManualRefresh} disabled={isLoading} className='cursor-pointer'>
                        <RefreshCw className="h-4 w-4 mr-2" />
                        Refresh
                    </Button>
                </div>

                {/* Filter Section */}
                <div className="flex items-center space-x-4">
                    <div className="flex items-center space-x-2">
                        <Filter className="h-4 w-4 text-gray-500" />
                        <span className="text-sm font-medium">Filters:</span>
                    </div>
                    
                    {/* Notes Filter */}
                    <div className="flex flex-col space-y-1">
                        <label className="text-xs text-gray-500">Notes</label>
                        <Input
                            placeholder="Filter by notes..."
                            value={(table.getColumn("notes")?.getFilterValue() as string) ?? ""}
                            onChange={(event) =>
                                table.getColumn("notes")?.setFilterValue(event.target.value)
                            }
                            className="w-64"
                        />
                    </div>

                    {/* Status Filter */}
                    <div className="flex flex-col space-y-1">
                        <label className="text-xs text-gray-500">Status</label>
                        <Select
                            value={(table.getColumn("status")?.getFilterValue() as string) ?? ""}
                            onValueChange={(value) => {
                                table.getColumn("status")?.setFilterValue(value === "all" ? "" : value);
                            }}
                        >
                            <SelectTrigger className="w-48 cursor-pointer">
                                <SelectValue placeholder="Select status..." />
                            </SelectTrigger>
                            <SelectContent>
                                <SelectItem value="all" className='cursor-pointer'>All Statuses</SelectItem>
                                {getUniqueStatuses().map((status) => (
                                    <SelectItem key={status} value={status} className='cursor-pointer'>
                                        <div className="flex items-center">
                                            <div className={`w-2 h-2 rounded-full mr-2 ${
                                                status === "OPEN" ? "bg-blue-500" :
                                                status === "IN_PROGRESS" ? "bg-amber-500" :
                                                status === "FULFILLED" ? "bg-green-500" :
                                                status === "CANCELED" ? "bg-red-500" :
                                                status === "EXPIRED" ? "bg-gray-500" :
                                                "bg-gray-500"
                                            }`} />
                                            {status}
                                        </div>
                                    </SelectItem>
                                ))}
                            </SelectContent>
                        </Select>
                    </div>

                    {/* Clear Filters Button */}
                    {hasActiveFilters() && (
                        <Button
                            variant="outline"
                            size="sm"
                            onClick={clearFilters}
                            className="sm:h-9 h-auto self-end cursor-pointer"
                        >
                            <X className="h-2 w-2 mr-2" />
                            Clear Filters
                        </Button>
                    )}
                </div>

                {/* Table Controls */}
                <div className="flex items-center justify-between">
                    <div className="flex items-center space-x-2">
                        <span className="text-sm text-gray-500">
                        Showing {table.getState().pagination.pageIndex * table.getState().pagination.pageSize + 1} - {Math.min((table.getState().pagination.pageIndex + 1) * table.getState().pagination.pageSize, table.getFilteredRowModel().rows.length)} of {table.getFilteredRowModel().rows.length} requests
                        </span>
                    </div>
                    
                    <DropdownMenu>
                        <DropdownMenuTrigger asChild>
                            <Button variant="outline" className='cursor-pointer'>
                                Columns <ChevronDown className="ml-2 h-4 w-4" />
                            </Button>
                        </DropdownMenuTrigger>
                        <DropdownMenuContent align="end">
                            {table
                                .getAllColumns()
                                .filter((column) => column.getCanHide())
                                .map((column) => {
                                    return (
                                        <DropdownMenuCheckboxItem
                                            key={column.id}
                                            className="capitalize"
                                            checked={column.getIsVisible()}
                                            onCheckedChange={(value) =>
                                                column.toggleVisibility(!!value)
                                            }
                                        >
                                            {getColumnDisplayName(column.id)}
                                        </DropdownMenuCheckboxItem>
                                    )
                                })}
                        </DropdownMenuContent>
                    </DropdownMenu>
                </div>
            </div>

            <div className="rounded-md border">
                <Table>
                    <TableHeader>
                        {table.getHeaderGroups().map((headerGroup) => (
                            <TableRow key={headerGroup.id}>
                                {headerGroup.headers.map((header) => {
                                    return (
                                        <TableHead key={header.id}>
                                            {header.isPlaceholder
                                                ? null
                                                : flexRender(
                                                    header.column.columnDef.header,
                                                    header.getContext()
                                                )}
                                        </TableHead>
                                    )
                                })}
                            </TableRow>
                        ))}
                    </TableHeader>
                    <TableBody>
                        {table.getRowModel().rows?.length ? (
                            table.getRowModel().rows.map((row) => (
                                <TableRow
                                    key={row.id}
                                    data-state={row.getIsSelected() && "selected"}
                                >
                                    {row.getVisibleCells().map((cell) => (
                                        <TableCell key={cell.id}>
                                            {flexRender(
                                                cell.column.columnDef.cell,
                                                cell.getContext()
                                            )}
                                        </TableCell>
                                    ))}
                                </TableRow>
                            ))
                        ) : (
                            <TableRow>
                                <TableCell
                                    colSpan={columns.length}
                                    className="h-24 text-center"
                                >
                                    No requests found.
                                </TableCell>
                            </TableRow>
                        )}
                    </TableBody>
                </Table>
            </div>
            <div className="flex items-center justify-end space-x-2 py-4">
                <div className="flex-1 text-sm text-muted-foreground">
                    {table.getFilteredSelectedRowModel().rows.length} of{" "}
                    {table.getFilteredRowModel().rows.length} row(s) selected.
                </div>
                <div className="space-x-2">
                    <Button
                        variant="outline"
                        size="sm"
                        onClick={() => table.previousPage()}
                        disabled={!table.getCanPreviousPage()}
                        className='cursor-pointer'
                    >
                        Previous
                    </Button>
                    <Button
                        variant="outline"
                        size="sm"
                        onClick={() => table.nextPage()}
                        disabled={!table.getCanNextPage()}
                        className='cursor-pointer'
                    >
                        Next
                    </Button>
                </div>
            </div>
        </div>
    )
};

export default Requests;