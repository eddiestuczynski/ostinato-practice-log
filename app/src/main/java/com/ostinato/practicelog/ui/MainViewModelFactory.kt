package com.ostinato.practicelog.ui

import androidx.lifecycle.ViewModel
import androidx.lifecycle.ViewModelProvider
import com.ostinato.practicelog.data.preferences.UserPreferencesRepository
import com.ostinato.practicelog.data.repository.PracticeRepository

/**
 * Android ViewModel factory.
 *
 * The desktop app constructs [MainViewModel] directly, so this factory lives beside
 * the Android activity rather than in the shared view-model source file.
 */
class MainViewModelFactory(
    private val repository: PracticeRepository,
    private val preferences: UserPreferencesRepository
) : ViewModelProvider.Factory {
    @Suppress("UNCHECKED_CAST")
    override fun <T : ViewModel> create(modelClass: Class<T>): T {
        if (modelClass.isAssignableFrom(MainViewModel::class.java)) {
            return MainViewModel(repository, preferences) as T
        }
        throw IllegalArgumentException("Unknown ViewModel class: ${modelClass.name}")
    }
}
