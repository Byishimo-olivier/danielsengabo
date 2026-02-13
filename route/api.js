const express=require('express');
const Route=express.Router();

const db=require('../db');
Route.get('/',(req,res)=>{
    // console.log(req.data);
    res.send('api');
});

Route.post('/login',async (req,res)=>{
    const {email,password}=req.body;
    db.query('SELECT * FROM users', (error, results) => {
    if (error) {
        console.error("Error fetching departments:", error);
        res.json([{error: "invalid credentails"}]);
    // reject(error); // Reject the Promise if there's an error
    } else {
        res.json([{success: results}]);
    // resolve(results); // Resolve the Promise with the fetched data
    }
    });

});
Route.post('/sign-up',async (req,res)=>{
    const {email,phone,password}=req.body;
    db.query('INSERT INTO users SET ?',{email: email,phone: phone,password: password}, (error, results) => {
    if (error) {
        console.error("Error fetching departments:", error);
        res.json([{error: "invalid credentails"}]);
    // reject(error); // Reject the Promise if there's an error
    } else {
        res.json([{success: results}]);
    // resolve(results); // Resolve the Promise with the fetched data
    }
    });

});
Route.post('/register-employee',async (req,res)=>{
    console.log(req);
    const {FirstName,LastName,Position,Address,Telephone,Gender,hiredDate}=req.body;
    if(FirstName == ""||FirstName==undefined||FirstName==null){
        console.log("please enter your first name");
        res.json([ "please enter your first name"]);
        // return ({error:"please enter your first name"});
    }else if(Position==""||Position==undefined||Position==null){
        console.log("position field is required");
        res.json(["position field is required"]);
        // return ({error:"position field is required"});
    }else if(Telephone<10||isNaN(Telephone)||Telephone<0){
        console.log("invalid telephone number");
        res.json(["invalid telephone number"]);
        // return ({error:"invalid telephone number"});
    }else if(Gender==""||Gender==undefined||Gender==null){
        console.log("gender field is required");
        res.json(["gender field is required"]);
        // return ({error:"gender field is required"});
    }else if(hiredDate==""||hiredDate==undefined||hiredDate==null){
        try {
            const { FirstName, LastName, Position, Address, Telephone, Gender, hiredDate } = req.body;

            const result = await db.query('INSERT INTO `employee` SET ?', {
            FirstName: FirstName,
            LastName: LastName,
            Position: Position,
            Address: Address,
            Telephone: Telephone,
            Gender: Gender,
            // hiredDate: hiredDate,
            });
            // console.log("sent");
            // res.redirect('http://localhost:5173/employees');
             res.json(["registered successfully"]); // Include insertId if needed

            return { message: "registered successfully"}; // Include insertId if needed
            
        } catch (error) {
            console.error("Error registering employee:",error);
            // res.redirect('http://localhost:5173/employees');
            res.json(["registration failed" ]); // Provide error details
            return { message: "registration failed" }; // Provide error details
        }
    }else{
        try {
            const { FirstName, LastName, Position, Address, Telephone, Gender, hiredDate } = req.body;
            
            const result = await db.query('INSERT INTO `employee` SET ?', {
                FirstName: FirstName,
                LastName: LastName,
                Position: Position,
                Address: Address,
                Telephone: Telephone,
                Gender: Gender,
                hiredDate: hiredDate,
            });
            console.log("sent");

            res.json(["registered successfully"]); // Include insertId if needed

        } catch (error) {
            console.error("Error registering employee:",error);
            res.json([ "registration failed" ]); // Provide error details
        }
    }
});
// -------------------update-----------------------------
Route.put('/update-employee/:id',async (req,res)=>{
    const id=req.params.id;
    console.log(id);
    const {FirstName,LastName,package,Address,Telephone,Gender,hiredDate}=req.body;
    if(FirstName == ""||FirstName==undefined||FirstName==null){
        console.log("please enter your first name");
        res.json([ "please enter your first name"]);
        // return ({error:"please enter your first name"});
    }else if(Position==""||Position==undefined||Position==null){
        console.log("position field is required");
        res.json(["position field is required"]);
        // return ({error:"position field is required"});
    }else if(Telephone<10||isNaN(Telephone)||Telephone<0){
        console.log("invalid telephone number");
        res.json(["invalid telephone number"]);
        // return ({error:"invalid telephone number"});
    }else if(Gender==""||Gender==undefined||Gender==null){
        console.log("gender field is required");
        res.json(["gender field is required"]);
        // return ({error:"gender field is required"});
    }else{
        try {
            const { FirstName, LastName, Position, Address, Telephone, Gender, hiredDate } = req.body;

            const result = await db.query(`UPDATE employee SET FirstName='${FirstName}',LastName='${LastName}',Position='${Position}',Address='${Address}',Telephone='${Telephone}',Gender='${Gender}' WHERE employeeNumber='${id}'`);
            // console.log("sent");
            // res.redirect('http://localhost:5173/employees');
            res.json(["updated successfully"]);
            // return { message: "registered successfully"}; // Include insertId if needed
            
        } catch (error) {
            console.error("Error registering employee:",error);
            res.json([ ...error]);
            // res.redirect('http://localhost:5173/employees');
            // res.json([{ message: "registration failed" }]); // Provide error details
        }
    // }else{
    //     try {
    //         const { FirstName, LastName, Position, Address, Telephone, Gender, hiredDate } = req.body;
            
    //         const result = await db.query('INSERT INTO `employee` SET ?', {
    //             FirstName: FirstName,
    //             LastName: LastName,
    //             Position: Position,
    //             Address: Address,
    //             Telephone: Telephone,
    //             Gender: Gender,
    //             hiredDate: hiredDate,
    //         });
    //         console.log("sent");

    //         return { message: "registered successfully"}; // Include insertId if needed

    //     } catch (error) {
    //         console.error("Error registering employee:",error);
    //         return { message: "registration failed" }; // Provide error details
    //     }
    }
});

Route.get('/get-package',(req,res)=>{
    db.query('SELECT * FROM package', (error, results) => {
        if (error) {
        res.json([ ...error]);
        console.error("Error fetching package:", error);
        } else {
            res.json(results);
        }
    });
});
Route.get('/get-employees',(req,res)=>{
    var arr=[];
    db.query('SELECT * FROM employee', (error, results) => {
    if (error) {
        res.json([ ...error]);
        console.error("Error fetching departments:", error);
    // reject(error); // Reject the Promise if there's an error
    } else {
        res.json(results);
    // resolve(results); // Resolve the Promise with the fetched data
    }
    });
});
Route.delete('/delete-employee/:id',(req,res)=>{
   try{
        const id=req.params.id;
        db.query('DELETE FROM `employee` WHERE ?',{employeeNumber:id},(error,results)=>{
            if(error){
                console.log(error);
                res.json([{error: error}])
            }else{
                res.json([{success:"deleted successfully"}])
            }
        })
   }catch(error){
     res.json([{error: error}])
   }
});

module.exports = Route;
