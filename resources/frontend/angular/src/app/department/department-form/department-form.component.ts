import { Component, OnInit } from '@angular/core';
import { FormBuilder, FormGroup, Validators } from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';
import { ToastrService } from 'ngx-toastr';
import { Department } from '@core/domain-classes/user';
import { UserService } from '../../user/user.service';

@Component({
  selector: 'app-department-form',
  templateUrl: './department-form.component.html',
  styleUrls: ['./department-form.component.scss']
})
export class DepartmentFormComponent implements OnInit {
  departmentForm: FormGroup;
  isEditMode = false;
  departmentId: string;

  constructor(
    private fb: FormBuilder,
    private userService: UserService,
    private toastr: ToastrService,
    private router: Router,
    private route: ActivatedRoute
  ) {}

  ngOnInit(): void {
    this.departmentForm = this.fb.group({
      name: ['', Validators.required],
      code: ['', Validators.required],
      description: [''],
      isActive: [true]
    });
    
    this.route.paramMap.subscribe(params => {
      const id = params.get('id');
      if (id) {
        this.isEditMode = true;
        this.departmentId = id;
        this.loadDepartment(id);
      }
    });
  }

  loadDepartment(id: string) {
    this.userService.getDepartment(id).subscribe(
      (department: Department) => {
        this.departmentForm.patchValue({
          name: department.name,
          code: department.code,
          description: department.description,
          isActive: department.isActive
        });
      },
      (error) => {
        this.toastr.error('Error loading department');
        this.router.navigate(['/departments']);
      }
    );
  }

  saveDepartment() {
    if (this.departmentForm.invalid) {
      this.toastr.error('Please fill all required fields');
      return;
    }
    
    const department: Department = this.departmentForm.value;
    
    if (this.isEditMode) {
      this.userService.updateDepartment(this.departmentId, department).subscribe(
        () => {
          this.toastr.success('Department updated successfully');
          this.router.navigate(['/departments']);
        },
        (error) => {
          this.toastr.error('Error updating department');
        }
      );
    } else {
      this.userService.createDepartment(department).subscribe(
        () => {
          this.toastr.success('Department created successfully');
          this.router.navigate(['/departments']);
        },
        (error) => {
          this.toastr.error('Error creating department');
        }
      );
    }
  }

  cancel() {
    this.router.navigate(['/departments']);
  }
} 