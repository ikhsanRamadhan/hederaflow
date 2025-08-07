// Default DAO template
export const DEFAULT_DAO_TEMPLATE = `// SPDX-License-Identifier: MIT
pragma solidity ^0.8.9;

contract SimpleDAO {
    struct Proposal {
        string description;
        uint yesVotes;
        uint noVotes;
        uint deadline;
        bool executed;
        mapping(address => bool) voted;
    }
    
    Proposal[] public proposals;
    mapping(address => bool) public members;
    mapping(address => bool) public admins;
    uint public memberCount;
    uint public constant VOTING_DURATION = 3 days;
    uint public requiredQuorumPct = 55;
    
    constructor() {
        // Set initial admins
        address admin = address(0x1234567890abcdef1234567890abcdef12345678);
        
        admins[admin] = true;
        
        // Set initial members
        members[admin] = true;
        
        memberCount = 1;
    }
    
    modifier onlyMember() {
        require(members[msg.sender], "Not a DAO member");
        _;
    }
    
    modifier onlyAdmin() {
        require(admins[msg.sender], "Only admin can perform this");
        _;
    }
    
    function addAdmin(address newAdmin) external onlyAdmin {
        require(!admins[newAdmin], "Already admin");
        admins[newAdmin] = true;
        
        // Also add as member if not already a member
        if (!members[newAdmin]) {
            members[newAdmin] = true;
            memberCount++;
        }
    }
    
    function removeAdmin(address admin) external onlyAdmin {
        require(admins[admin], "Not an admin");
        require(admin != msg.sender, "Cannot remove yourself");
        admins[admin] = false;
    }
    
    function isAdmin(address user) external view returns (bool) {
        return admins[user];
    }
    
    function registerMember(address newMember) external onlyAdmin {
        require(!members[newMember], "Already a member");
        members[newMember] = true;
        memberCount++;
    }
    
    function removeMember(address member) external onlyAdmin {
        require(members[member], "Not a member");
        require(!admins[member], "Cannot remove admin as member");
        members[member] = false;
        memberCount--;
    }
    
    function setQuorumPercentage(uint newPct) external onlyAdmin {
        require(newPct <= 100, "Invalid percentage");
        require(newPct > 0, "Percentage must be greater than 0");
        requiredQuorumPct = newPct;
    }

    function setVotingDuration(uint newDuration) external onlyAdmin {
        require(newDuration > 0, "Duration must be greater than 0");
        VOTING_DURATION = newDuration;
    }
    
    // createProposal with returns the proposalId
    function createProposal(string memory _description) external onlyMember returns (uint proposalId) {
        proposalId = proposals.length;
        Proposal storage p = proposals.push();
        p.description = _description;
        p.deadline = block.timestamp + VOTING_DURATION;
        return proposalId;
    }
    
    function vote(uint proposalId, bool support) external onlyMember {
        require(proposalId < proposals.length, "Invalid proposal ID");
        Proposal storage p = proposals[proposalId];
        require(!p.voted[msg.sender], "Already voted");
        require(block.timestamp < p.deadline, "Voting ended");
        
        p.voted[msg.sender] = true;
        if (support) {
            p.yesVotes++;
        } else {
            p.noVotes++;
        }
    }
    
    function canExecute(uint proposalId) public view returns (bool passed, string memory reason) {
        require(proposalId < proposals.length, "Invalid proposal ID");
        Proposal storage p = proposals[proposalId];
        
        if (block.timestamp < p.deadline) return (false, "Voting still ongoing");
        if (p.executed) return (false, "Already executed");
        
        uint totalVotes = p.yesVotes + p.noVotes;
        if (totalVotes == 0) return (false, "No votes cast");
        
        uint votePct = totalVotes * 100 / memberCount;
        if (votePct < requiredQuorumPct) return (false, "Quorum not reached");
        if (p.yesVotes <= p.noVotes) return (false, "Majority not in favor");
        
        return (true, "Passed");
    }
    
    function execute(uint proposalId) external onlyMember {
        require(proposalId < proposals.length, "Invalid proposal ID");
        Proposal storage p = proposals[proposalId];
        
        (bool ok, string memory reason) = canExecute(proposalId);
        require(ok, reason);
        
        p.executed = true;
    }
    
    function getProposal(uint id) external view returns (
        string memory desc,
        uint yes,
        uint no,
        uint deadline,
        bool executed
    ) {
        require(id < proposals.length, "Invalid proposal ID");
        Proposal storage p = proposals[id];
        return (p.description, p.yesVotes, p.noVotes, p.deadline, p.executed);
    }
    
    function totalProposals() external view returns (uint) {
        return proposals.length;
    }
    
    function getMemberCount() external view returns (uint) {
        return memberCount;
    }
    
    function getQuorumPercentage() external view returns (uint) {
        return requiredQuorumPct;
    }
    
    function getVotingDuration() external view returns (uint) {
        return VOTING_DURATION;
    }

    function getAdminCount() external view returns (uint) {
        return admins.length;
    }
}`;